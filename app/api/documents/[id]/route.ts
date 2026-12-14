import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session?.user) return Response.json({ error: "Sign in to delete documents." }, { status: 401 });
    const { id } = await context.params;
    const result = await getDb().query(
      "DELETE FROM documents WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, session.user.id],
    );
    if (!result.rowCount) return Response.json({ error: "Document not found." }, { status: 404 });
    return Response.json({ success: true });
  } catch (error) {
    console.error("Document deletion failed:", error);
    return Response.json({ error: "Unable to delete this document." }, { status: 500 });
  }
}
