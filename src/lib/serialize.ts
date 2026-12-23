import { NextResponse } from "next/server";

export function serializeBigInts<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value
    )
  ) as T;
}

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(serializeBigInts(data), { status });
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
