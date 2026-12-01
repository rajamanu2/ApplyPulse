import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, importExcelBufferToDb } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please upload an Excel (.xlsx / .csv) file." }, { status: 400 });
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
