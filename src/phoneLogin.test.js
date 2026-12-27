import test from "node:test";
import assert from "node:assert/strict";
import { mainlandPhone, matchesLogin, requestBinding } from "./cloudbase/phone.js";

const phone = "+86 13800000001";

test("登录统一大陆号码格式，不把其他国家和无效号码发给短信服务", () => {
  for (const input of ["13800000001", "138-0000-0001", "+8613800000001", "0086 13800000001", phone]) {
    assert.equal(mainlandPhone(input), phone);
  }
  for (const input of ["", undefined, "+1 13800000001", "1380000000", "1380000000x", "12012345678", "a@b.com"]) {
    assert.equal(mainlandPhone(input), "");
  }
});

test("校验登录身份时手机号和邮箱独立，拒绝匿名、缺失和错误身份", () => {
  const user = {id:"reader", phone:"13800000001", email:"user@example.test"};
  assert.ok(matchesLogin(user, {phone}));
  assert.ok(matchesLogin(user, {email:"User@example.test"}));
  assert.ok(matchesLogin(user, null));
  assert.ok(!matchesLogin(user, {phone:"+86 13800000002"}));
  assert.ok(!matchesLogin(user, {phone:""}));
  assert.ok(!matchesLogin({ ...user, is_anonymous:true }, {phone}));
  assert.ok(!matchesLogin({phone}, {phone}));
});

test("绑定前和提交前检查原账号，不覆盖已有绑定，结果须同时匹配 UID 和手机号", async () => {
  let owner = {id:"one"}, sent = 0, verified = 0;
  let returned = {id:"two", phone};
  const auth = {
    getUser: async cached => {
      assert.equal(cached, false);
      return {data:{user:owner}};
    },
    updateUser: async attrs => {
      sent++;
      assert.deepEqual(attrs, {phone});
      return {data:{verifyOtp:async args => {
        verified++;
        assert.deepEqual(args, {phone, token:"123456"});
        return {data:{user:returned}};
      }}};
    },
  };
  await assert.rejects(requestBinding(auth, "two", phone));
  await assert.rejects(requestBinding(auth, "one", "invalid"));
  owner = {id:"one",phone};
  await assert.rejects(requestBinding(auth, "one", phone));
  assert.equal(sent,0);
  owner = {id:"one"};
  const verify = await requestBinding(auth,"one",phone);
  owner = {id:"two"};
  await assert.rejects(verify("123456"));
  assert.equal(verified,0);
  owner = {id:"one"};
  await assert.rejects(verify("123456"));
  returned = {id:"one",phone:"+86 13800000002"};
  await assert.rejects(verify("123456"));
  returned = {id:"one",phone};
  assert.equal(await verify("123456"),phone);
});
