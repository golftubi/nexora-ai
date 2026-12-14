import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url);
const destination = new URL("../public/pdf.worker.min.mjs", import.meta.url);
await mkdir(new URL("../public/", import.meta.url), { recursive: true });
await copyFile(source, destination);
console.log("Copied PDF.js worker into public assets.");
