import cors from "cors";
import express, { type Request, type Response } from "express";
import multer from "multer";
import { parse } from "csv-parse/sync";

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.text({ type: ["text/csv", "text/plain", "application/csv"], limit: "2mb" }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

type CsvRow = Record<string, string>;
type FieldError = { rowNumber: number; field: string; message: string };
type PreviewRow = {
  rowNumber: number;
  sku: string;
  name: string;
  price: number | null;
  stock: number | null;
  valid: boolean;
  errors: FieldError[];
};

const requiredHeaders = ["sku", "name", "price", "stock"] as const;

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

app.post("/api/validate-csv", upload.single("file"), (request: Request, response: Response) => {
  const csvText = request.file ? request.file.buffer.toString("utf8") : request.body;
  if (typeof csvText !== "string" || csvText.trim() === "") {
    response.status(400).json({ error: "Upload a non-empty CSV in the multipart `file` field or send a text/csv body." });
    return;
  }

  let records: CsvRow[];
  try {
    records = parse(csvText, {
      bom: true,
      columns: (headers: string[]) => headers.map((header) => header.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
    }) as CsvRow[];
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not parse CSV.";
    response.status(400).json({ error: message });
    return;
  }

  if (records.length === 0) {
    response.status(400).json({ error: "CSV must include a header row and at least one product row." });
    return;
  }

  const headers = Object.keys(records[0]);
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    response.status(400).json({ error: `Missing required columns: ${missingHeaders.join(", ")}.` });
    return;
  }

  const seenSkus = new Set<string>();
  const errors: FieldError[] = [];
  const rows: PreviewRow[] = records.map((record, index) => {
    const rowNumber = index + 2;
    const rowErrors: FieldError[] = [];
    const sku = (record.sku ?? "").trim();
    const name = (record.name ?? "").trim();
    const rawPrice = (record.price ?? "").trim();
    const rawStock = (record.stock ?? "").trim();
    const priceValue = rawPrice === "" ? Number.NaN : Number(rawPrice);
    const stockValue = rawStock === "" ? Number.NaN : Number(rawStock);

    if (!sku) rowErrors.push({ rowNumber, field: "sku", message: "SKU is required." });
    else {
      const normalizedSku = sku.toLocaleLowerCase();
      if (seenSkus.has(normalizedSku)) rowErrors.push({ rowNumber, field: "sku", message: "SKU is duplicated in this file." });
      else seenSkus.add(normalizedSku);
    }

    if (!name) rowErrors.push({ rowNumber, field: "name", message: "Name is required." });
    if (rawPrice === "") rowErrors.push({ rowNumber, field: "price", message: "Price is required." });
    else if (!Number.isFinite(priceValue)) rowErrors.push({ rowNumber, field: "price", message: "Price must be a number." });
    else if (priceValue < 0) rowErrors.push({ rowNumber, field: "price", message: "Price must be nonnegative." });
    if (rawStock === "") rowErrors.push({ rowNumber, field: "stock", message: "Stock is required." });
    else if (!Number.isFinite(stockValue) || !Number.isInteger(stockValue)) rowErrors.push({ rowNumber, field: "stock", message: "Stock must be a whole number." });
    else if (stockValue < 0) rowErrors.push({ rowNumber, field: "stock", message: "Stock must be nonnegative." });

    errors.push(...rowErrors);
    return {
      rowNumber,
      sku,
      name,
      price: Number.isFinite(priceValue) ? priceValue : null,
      stock: Number.isFinite(stockValue) ? stockValue : null,
      valid: rowErrors.length === 0,
      errors: rowErrors,
    };
  });

  response.json({
    rows,
    validCount: rows.filter((row) => row.valid).length,
    invalidCount: rows.filter((row) => !row.valid).length,
    errors,
  });
});

app.listen(port, () => {
  console.log(`ImportCheck API listening at http://localhost:${port}`);
});
