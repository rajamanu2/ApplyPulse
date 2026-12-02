import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, importExcelBufferToDb } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required to import global HR contacts." }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please upload an Excel (.xlsx / .csv) file." }, { status: 400 });
    }

    const lowerName = (file.name || "").toLowerCase();
    if (!/\.(xlsx|xls|csv)$/i.test(lowerName)) {
      return NextResponse.json(
        { error: "Invalid file type. Only .xlsx, .xls, or .csv files are allowed." },
        { status: 400 }
      );
    }

    const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
    if (file.size <= 0 || file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const db = getDb();
    const result = importExcelBufferToDb(db, buffer, file.name);

    return NextResponse.json({
      ok: true,
      filename: file.name,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import Excel file" },
      { status: 500 }
    );
  }
}
