import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ensureFreeSubscription } from "@/lib/free-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARACTERS = 150_000;
const allowedExtensions = new Set(["pdf", "docx", "txt"]);

export async function GET(request: Request) {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session?.user) return Response.json({ error: "Sign in to view your documents." }, { status: 401 });
    const subscription = await ensureFreeSubscription(session.user.id);
    const result = await getDb().query(
      `SELECT id, filename, mime_type AS "mimeType", file_size AS "fileSize",
              project_id AS "projectId", created_at AS "createdAt"
       FROM documents WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [session.user.id],
    );
    const usage = await getDb().query(
      "SELECT count(*)::int AS used FROM document_upload_events WHERE user_id = $1 AND created_at >= ((date_trunc('month', now() AT TIME ZONE 'UTC')) AT TIME ZONE 'UTC')",
      [session.user.id],
    );
    return Response.json({
      documents: result.rows,
      usage: {
        used: Number(usage.rows[0]?.used ?? 0),
        limit: Number(subscription.limits.file_uploads_per_month ?? 5),
        maxFileSizeMb: Number(subscription.limits.max_file_size_mb ?? 10),
      },
    });
  } catch (error) {
    console.error("Document list failed:", error);
    return Response.json({ error: "Unable to load your documents." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session?.user) return Response.json({ error: "Sign in to upload documents." }, { status: 401 });
    const subscription = await ensureFreeSubscription(session.user.id);
    const body = await request.json() as {
      filename?: unknown; mimeType?: unknown; fileSize?: unknown;
      extractedText?: unknown; projectId?: unknown;
    };
    const filename = typeof body.filename === "string"
      ? body.filename.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim().slice(0, 180)
      : "";
    const extension = filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().slice(0, 120) : "";
    const fileSize = Number(body.fileSize);
    const extractedText = typeof body.extractedText === "string" ? body.extractedText.replace(/\u0000/g, "").trim() : "";
    const projectId = typeof body.projectId === "string" ? body.projectId : null;
    if (projectId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return Response.json({ error: "Invalid Project reference." }, { status: 400 });
    }
    const maxBytes = Number(subscription.limits.max_file_size_mb ?? 10) * 1024 * 1024;
    const uploadLimit = Number(subscription.limits.file_uploads_per_month ?? 5);

    if (!filename || !allowedExtensions.has(extension)) {
      return Response.json({ error: "Only PDF, DOCX and TXT files are supported." }, { status: 400 });
    }
    if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > Math.min(MAX_FILE_BYTES, maxBytes)) {
      return Response.json({ error: "The file exceeds your Nexora Free file-size limit." }, { status: 413 });
    }
    if (!extractedText || extractedText.length > MAX_EXTRACTED_CHARACTERS) {
      return Response.json({ error: "The extracted document text is empty or exceeds the 150,000-character processing limit." }, { status: 400 });
    }
    if (extension === "pdf" && mimeType && mimeType !== "application/pdf" && mimeType !== "application/octet-stream") {
      return Response.json({ error: "The selected file type does not match its PDF extension." }, { status: 400 });
    }
    if (extension === "docx" && mimeType && mimeType !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && mimeType !== "application/octet-stream") {
      return Response.json({ error: "The selected file type does not match its DOCX extension." }, { status: 400 });
    }
    if (extension === "txt" && mimeType && mimeType !== "text/plain" && mimeType !== "application/octet-stream") {
      return Response.json({ error: "The selected file type does not match its TXT extension." }, { status: 400 });
    }

    const db = getDb();
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["documents:" + session.user.id]);
      if (projectId) {
        const project = await client.query("SELECT id FROM projects WHERE id = $1 AND user_id = $2", [projectId, session.user.id]);
        if (!project.rowCount) {
          await client.query("ROLLBACK");
          return Response.json({ error: "Project not found." }, { status: 404 });
        }
      }
      const count = await client.query(
        "SELECT count(*)::int AS used FROM document_upload_events WHERE user_id = $1 AND created_at >= ((date_trunc('month', now() AT TIME ZONE 'UTC')) AT TIME ZONE 'UTC')",
        [session.user.id],
      );
      const used = Number(count.rows[0]?.used ?? 0);
      if (used >= uploadLimit) {
        await client.query("ROLLBACK");
        return Response.json({ error: "You have reached your Nexora Free monthly document-upload allowance.", usage: { used, limit: uploadLimit } }, { status: 403 });
      }
      const inserted = await client.query(
        `INSERT INTO documents (user_id, project_id, filename, mime_type, file_size, extracted_text)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, filename, mime_type AS "mimeType", file_size AS "fileSize",
                   project_id AS "projectId", created_at AS "createdAt"`,
        [session.user.id, projectId, filename, mimeType || "application/octet-stream", fileSize, extractedText],
      );
      await client.query("INSERT INTO document_upload_events (user_id) VALUES ($1)", [session.user.id]);
      await client.query("COMMIT");
      return Response.json({ document: inserted.rows[0], usage: { used: used + 1, limit: uploadLimit } }, { status: 201 });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Document upload failed:", error);
    return Response.json({ error: "Unable to save this document. Please try again." }, { status: 500 });
  }
}
