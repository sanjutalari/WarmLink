// Integration test against a local DynamoDB service. Never use the live member table.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
if (process.env.WL_TABLE || process.env.WL_TEST !== "1") throw Error("Use only isolated test storage");
const { db, TableName, init, get } = await import("../api/store.mjs");
const { control } = await import("../api/control.mjs");
const { mobileEvent } = await import("../api/android.mjs");
const { handler } = await import("../api/lambda.mjs");
await init();
const put = Item => db.send(new PutCommand({TableName,Item}));
const sub=randomUUID(), id=randomUUID();
const m={sub,email:"admin@example.invalid",role:"co",status:"approved",owner:true,pk:"MEMBERS",sk:sub};
await put(m);
await put({pk:"PHONE_TEST",sk:sub,id,expiresAt:Math.floor(Date.now()/1000)+3600});
const reg=await control(m,{type:"androidOn"});
const call=async(type, fields={}) => {
  const r=await handler({rawPath:"/android",requestContext:{domainName:"local.invalid",http:{method:"POST"}},
    headers:{origin:"https://local.invalid","content-type":"application/json"},
    body:JSON.stringify({...reg,type,...fields})});
  return {status:r.statusCode,...JSON.parse(r.body)};
};
assert.equal((await call("poll",{device:"invalid"})).status,403);
const first=await call("poll");
assert.deepEqual(first.events,[{kind:"adminTest",id}]);
assert.equal((await call("ackTest",{id})).ok,true);
assert.equal((await get("PHONE_TEST",sub)).expiresAt,1);
await mobileEvent(sub,"review");
const second=await call("poll");
assert.deepEqual(second.events.map(x=>x.kind),["review"]);
assert.deepEqual((await call("poll",{cursor:second.cursor})).events,[]);
await put({...m,status:"denied"});
assert.equal((await call("poll")).status,403);
assert.equal((await call("disable")).ok,true);
assert.equal((await call("poll")).status,403);
console.log("Local DynamoDB: device enrollment, admin test, ack, access review, cursor and revocation passed.");
db.destroy();
