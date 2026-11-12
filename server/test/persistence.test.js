import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../src/app.js";

let mongod;
const app = createApp();

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}, 240000);
afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

describe("saved analyses (real MongoDB engine, in memory)", () => {
  it("create, list, get, delete", async () => {
    const created = await request(app).post("/api/analyses").send({ name: "t1", kind: "analysis", params: { a: 1 }, result: { big: [1, 2, 3] } });
    expect(created.status).toBe(201);
    const id = created.body._id;
    const list = await request(app).get("/api/analyses");
    expect(list.body.map((x) => x._id)).toContain(id);
    expect(list.body[0].result).toBeUndefined(); // list endpoint omits the heavy payload
    const one = await request(app).get(`/api/analyses/${id}`);
    expect(one.body.result).toEqual({ big: [1, 2, 3] });
    expect((await request(app).delete(`/api/analyses/${id}`)).status).toBe(204);
    expect((await request(app).get(`/api/analyses/${id}`)).status).toBe(404);
  });
  it("validates payload and ids", async () => {
    expect((await request(app).post("/api/analyses").send({ name: "x" })).status).toBe(400);
    expect((await request(app).get("/api/analyses/not-an-id")).status).toBe(400);
  });
});
