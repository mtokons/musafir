import assert from "node:assert/strict";
import test from "node:test";
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { validateOrderLines } from "../src/lib/order-validation";
import type { CommunityOrder, Dish } from "../src/types";

test("browser-written orders are restricted by rules; visibility and admin delivery updates work with Firebase emulators", async () => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
  assert.equal(projectId, "demo-musafir");
  assert.equal(authHost, "127.0.0.1:9099");
  assert.equal(firestoreHost, "127.0.0.1:8080");

  const adminApp = initializeAdminApp({ projectId }, "integration-admin");
  const adminAuth = getAdminAuth(adminApp);
  const database = getAdminFirestore(adminApp);
  const clients = ["buyer", "seller", "other", "admin"].map(name => initializeApp({ projectId, apiKey: "demo-api-key" }, `integration-${name}`));

  try {
    const users = await Promise.all(["buyer", "seller", "other", "admin"].map(async role => {
      const email = `${role}@example.invalid`;
      const password = "test-password-only";
      await adminAuth.createUser({ uid: role, email, password });
      await database.doc(`users/${role}`).set({ uid: role, name: role, phone: "000000", role, approved: true });
      return { role, email, password };
    }));
    const dish: Dish = {
      id: "dish", title: { bn: "ভাত", de: "Reis" }, description: { bn: "", de: "" },
      history: { bn: "", de: "" }, taste: { bn: "", de: "" }, category: "curry", spice: 1,
      image: "", basePrice: 10, fee: 1, prep: { bn: "", de: "" },
      sellerId: "seller", alias: "kitchen", addons: [], available: true,
    };
    await database.doc("menus/dish").set(dish);

    const sessions = await Promise.all(clients.map(async (client, index) => {
      const auth = getAuth(client);
      connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
      const credential = await signInWithEmailAndPassword(auth, users[index].email, users[index].password);
      const firestore = getFirestore(client);
      connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
      await credential.user.getIdToken();
      return { firestore };
    }));

    const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
    const parts = Object.fromEntries(formatter.formatToParts(new Date(Date.now() + 7 * 86400_000)).map(part => [part.type, part.value]));
    const requestedFor = `${parts.year}-${parts.month}-${parts.day}T12:00`;
    const priced = validateOrderLines([{ dishId: "dish", quantity: 1, addonIds: [] }], new Map([["dish", dish]]));
    const orderRef = doc(collection(sessions[0].firestore, "orders"));
    const order: CommunityOrder = {
      id: orderRef.id, code: `MCH-${orderRef.id.slice(0, 8).toUpperCase()}`, buyerId: "buyer", buyerName: "buyer", buyerPhone: "000000",
      items: priced.lines, total: priced.totalCents / 100, feeTotal: priced.feeCents / 100, fulfilment: "delivery", note: "test",
      requestedFor, deliveryStatus: "awaiting_coordination", sellerStatuses: { seller: "pending" }, payment: "Pending", status: "pending",
      date: new Date().toISOString(),
    };
    const record = { ...order, sellerIds: priced.sellerIds };

    // Another user cannot place an order on the buyer's behalf, and buyers cannot pre-approve their own order.
    await assert.rejects(setDoc(doc(sessions[2].firestore, "orders", order.id), record), { code: "permission-denied" });
    await assert.rejects(setDoc(orderRef, { ...record, status: "completed" }), { code: "permission-denied" });
    await assert.rejects(setDoc(orderRef, { ...record, payment: "Completed" }), { code: "permission-denied" });
    await assert.rejects(setDoc(orderRef, { ...record, discount: 5 }), { code: "permission-denied" });

    const batch = writeBatch(sessions[0].firestore);
    batch.set(orderRef, record);
    for (const alert of [
      { targetUid: "buyer", targetRole: "buyer", message: `Order ${order.code} submitted.` },
      { targetUid: "seller", targetRole: "seller", message: `New pre-order ${order.code}.` },
      { targetRole: "admin", message: `New pre-order ${order.code}.` },
    ]) batch.set(doc(collection(sessions[0].firestore, "notifications")), { ...alert, orderId: order.id, createdAt: order.date });
    await batch.commit();
    assert.equal(order.requestedFor, requestedFor);
    assert.equal(order.deliveryStatus, "awaiting_coordination");
    assert.equal(order.total, 11);

    const refs = sessions.map(session => doc(session.firestore, "orders", order.id));
    assert.equal((await getDoc(refs[0])).data()?.requestedFor, requestedFor);
    assert.equal((await getDoc(refs[1])).exists(), true);
    await assert.rejects(getDoc(refs[2]), { code: "permission-denied" });
    await assert.rejects(updateDoc(refs[0], { deliveryStatus: "delivered" }), { code: "permission-denied" });
    await assert.rejects(updateDoc(refs[1], { deliveryStatus: "delivered" }), { code: "permission-denied" });
    await updateDoc(refs[1], { "sellerStatuses.seller": "ready" });
    await updateDoc(refs[3], { deliveryStatus: "out_for_delivery" });
    assert.equal((await getDoc(refs[0])).data()?.deliveryStatus, "out_for_delivery");

    const notifications = await database.collection("notifications").where("orderId", "==", order.id).get();
    assert.equal(notifications.size, 3);
  } finally {
    await Promise.all(clients.map(client => deleteApp(client)));
    await deleteAdminApp(adminApp);
  }
});
