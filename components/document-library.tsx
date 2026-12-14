"use client";

import { useEffect, useState } from "react";

type DocumentItem = {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  projectId: string | null;
  createdAt: string;
};

type Props = {
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  projectId: string | null;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_CHARACTERS = 150_000;

export default function DocumentLibrary({ selectedIds, onSelectionChange, projectId }: Props) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [usage, setUsage] = useState({ used: 0, limit: 5, maxFileSizeMb: 10 });
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/documents", { cache: "no-store" });
      const data = await response.json() as { documents?: DocumentItem[]; usage?: typeof usage; error?: string };
      if (!response.ok) throw new Error(data.error || "Unable to load documents.");
      const next = data.documents || [];
      setDocuments(next);
      if (data.usage) setUsage(data.usage);
      onSelectionChange(selectedIds.filter((id) => next.some((item) => item.id === id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load documents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  function toggle(id: string) {
    onSelectionChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id].slice(0, 5));
  }

  async function extractText(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension === "txt") return file.text();
    if (extension === "docx") {
      const mammoth = await import("mammoth/mammoth.browser");
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return result.value;
    }
    if (extension === "pdf") {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        isEvalSupported: false,
      }).promise;
      const pages: string[] = [];
      let total = 0;
      try {
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();
          const text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
          pages.push(text);
          total += text.length;
          if (total > MAX_TEXT_CHARACTERS) break;
        }
      } finally {
        await pdf.destroy();
      }
      return pages.join("\n\n");
    }
    throw new Error("Choose a PDF, DOCX or TXT document.");
  }

  async function upload(file?: File) {
    if (!file) return;
    setError("");
    setNotice("");
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "docx", "txt"].includes(extension || "")) {
      setError("Only PDF, DOCX and TXT files are supported.");
      return;
    }
    if (file.size < 1 || file.size > Math.min(MAX_FILE_BYTES, usage.maxFileSizeMb * 1024 * 1024)) {
      setError("This file exceeds your " + usage.maxFileSizeMb + " MB file-size limit.");
      return;
    }
    if (usage.used >= usage.limit) {
      setError("You have reached your monthly document-upload allowance.");
      return;
    }
    setWorking(true);
    try {
      const extractedText = (await extractText(file)).replace(/\u0000/g, "").trim();
      if (!extractedText) throw new Error("No readable text was found. Scanned PDFs need OCR, which is not included in this release.");
      if (extractedText.length > MAX_TEXT_CHARACTERS) throw new Error("This document contains too much extracted text. The limit is 150,000 characters per document.");
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          fileSize: file.size,
          extractedText,
          projectId,
        }),
      });
      const data = await response.json() as { document?: DocumentItem; usage?: typeof usage; error?: string };
      if (!response.ok || !data.document) throw new Error(data.error || "Unable to save this document.");
      setDocuments((current) => [data.document!, ...current]);
      if (data.usage) setUsage((current) => ({ ...current, used: data.usage!.used, limit: data.usage!.limit }));
      onSelectionChange([...selectedIds, data.document.id].slice(0, 5));
      setNotice("Document processed and added to your library. Its extracted text is ready to use in chat.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Document processing failed.");
    } finally {
      setWorking(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this document from your Nexora library?")) return;
    setError("");
    const response = await fetch("/api/documents/" + id, { method: "DELETE" });
    const data = await response.json() as { error?: string };
    if (!response.ok) { setError(data.error || "Unable to delete document."); return; }
    setDocuments((current) => current.filter((item) => item.id !== id));
    onSelectionChange(selectedIds.filter((item) => item !== id));
    setNotice("Document deleted.");
    await refresh();
  }

  return (
    <section className="document-library" aria-label="Document library">
      <div className="document-library-heading">
        <div><strong>Document library</strong><small>Use up to five selected documents as reference in chat until you deselect them.</small></div>
        <span>{usage.used}/{usage.limit} monthly uploads</span>
      </div>
      <div className="document-upload-row">
        <label className="document-upload-button">
          {working ? "Processing…" : "＋ Upload PDF, DOCX or TXT"}
          <input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" disabled={working || usage.used >= usage.limit} onChange={(event) => { void upload(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </label>
        <small>Maximum {usage.maxFileSizeMb} MB per file</small>
      </div>
      {error && <p className="document-feedback error" role="alert">{error}</p>}
      {notice && <p className="document-feedback" role="status">{notice}</p>}
      {loading ? <p className="document-empty">Loading your documents…</p> : documents.length === 0 ? <p className="document-empty">No documents uploaded yet.</p> : (
        <ul className="document-list">
          {documents.map((document) => (
            <li key={document.id}>
              <label><input type="checkbox" checked={selectedIds.includes(document.id)} onChange={() => toggle(document.id)} disabled={!selectedIds.includes(document.id) && selectedIds.length >= 5} /><span><b>{document.filename}</b><small>{(document.fileSize / 1024).toFixed(0)} KB · {new Date(document.createdAt).toLocaleDateString()}</small></span></label>
              <button type="button" onClick={() => void remove(document.id)} aria-label={"Delete " + document.filename}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <p className="document-privacy">Files are read in your browser. Nexora stores extracted text and file details, not the original file. Document contents are treated as untrusted reference material.</p>
    </section>
  );
}
