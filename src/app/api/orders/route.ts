import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { validateOrderLines, type RequestedLine } from "../../../lib/order-validation";
import { validateRequestedFor } from "../../../lib/order-fulfilment";
import type { CommunityOrder, Dish } from "../../../types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class OrderRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function POST(request: Request) {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) return NextResponse.json({ error: "Order service is not configured." }, { status: 503 });
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return NextResponse.json({ error: "Sign in before placing an order." }, { status: 401 });

  const app = getApps().find(item => item.name === "musafir-orders")
    ?? initializeApp({ credential: applicationDefault(), projectId }, "musafir-orders");
  let buyerId: string;
  try {
    buyerId = (await getAuth(app).verifyIdToken(token, true)).uid;
  } catch {
    return NextResponse.json({ error: "Your session is invalid or expired. Please sign in again." }, { status: 401 });
  }

  let body: { items?: unknown; fulfilment?: unknown; note?: unknown; expectedTotalCents?: unknown; requestedFor?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid order request." }, { status: 400 });
  }
  if (!body || (body.fulfilment !== "pickup" && body.fulfilment !== "delivery")
    || typeof body.note !== "string" || body.note.length > 1000
    || !Number.isSafeInteger(body.expectedTotalCents)
    || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 30) {
    return NextResponse.json({ error: "Invalid order details." }, { status: 400 });
  }
  const items = body.items as Partial<RequestedLine>[];
  if (!items.every(item => item && typeof item.dishId === "string" && item.dishId.length > 0 && item.dishId.length <= 150 && !item.dishId.includes("/"))) {
    return NextResponse.json({ error: "Invalid menu selection." }, { status: 400 });
  }
  let requestedFor: string | undefined;
  try { requestedFor = validateRequestedFor(body.requestedFor); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid requested time." }, { status: 400 }); }

  try {
    const database = getFirestore(app);
    const ids = [...new Set(items.map(item => item.dishId as string))];
    const orderRef = database.collection("orders").doc();
    const fulfilment = body.fulfilment;
    const note = body.note.trim();
    const expectedTotalCents = body.expectedTotalCents;
    const order = await database.runTransaction(async transaction => {
      const profileSnapshot = await transaction.get(database.collection("users").doc(buyerId));
      const snapshots = await transaction.getAll(...ids.map(id => database.collection("menus").doc(id)));
      const profile = profileSnapshot.data();
      if (!profile || profile.role !== "buyer" || profile.approved !== true) {
        throw new OrderRequestError("A buyer account is required.", 403);
      }
      if (typeof profile.name !== "string" || typeof profile.phone !== "string" || !profile.phone.trim()) {
        throw new OrderRequestError("Your account needs a name and contact number.", 400);
      }
      const menus = new Map<string, Dish>();
      for (const snapshot of snapshots) {
        if (snapshot.exists) menus.set(snapshot.id, { ...snapshot.data(), id: snapshot.id } as Dish);
      }
      let priced: ReturnType<typeof validateOrderLines>;
      try {
        priced = validateOrderLines(items, menus);
      } catch (error) {
        throw new OrderRequestError(error instanceof Error ? error.message : "Invalid selection.", 400);
      }
      if (priced.totalCents !== expectedTotalCents) {
        throw new OrderRequestError("Menu prices have changed. Please rebuild your cart and review the new total.", 409);
      }
      const code = `MCH-${orderRef.id.slice(0, 8).toUpperCase()}`;
      const date = new Date().toISOString();
      const result: CommunityOrder = {
        id: orderRef.id, code, buyerId, buyerName: profile.name, buyerPhone: profile.phone,
        items: priced.lines, total: priced.totalCents / 100, feeTotal: priced.feeCents / 100,
        fulfilment, note, status: "pending",
        ...(requestedFor ? { requestedFor } : {}),
        ...(fulfilment === "delivery" ? { deliveryStatus: "awaiting_coordination" as const } : {}),
        sellerStatuses: Object.fromEntries(priced.sellerIds.map(id => [id, "pending"])),
        payment: "Pending", date,
      };
      transaction.create(orderRef, { ...result, sellerIds: priced.sellerIds });
      const alerts = [
        { targetUid: buyerId, targetRole: "buyer", message: `Order ${code} submitted.` },
        ...priced.sellerIds.map(uid => ({ targetUid: uid, targetRole: "seller", message: `New pre-order ${code}.` })),
        { targetRole: "admin", message: `New pre-order ${code}.` },
      ];
      for (const alert of alerts) {
        transaction.create(database.collection("notifications").doc(), { ...alert, orderId: result.id, createdAt: date });
      }
      return result;
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Could not create the pre-order.", error);
    return NextResponse.json({ error: "The order could not be submitted. Please try again." }, { status: 503 });
  }
}
