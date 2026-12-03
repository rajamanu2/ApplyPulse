import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function blockedResponse() {
  return new NextResponse("Access denied", {
    status: 403,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET() {
  return blockedResponse();
}

export async function HEAD() {
  return blockedResponse();
}

export async function POST() {
  return blockedResponse();
}

export async function PUT() {
  return blockedResponse();
}

export async function DELETE() {
  return blockedResponse();
}
