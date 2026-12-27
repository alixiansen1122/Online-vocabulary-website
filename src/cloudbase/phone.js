// CloudBase returns the dialing prefix separated by a space, including on restored sessions.
export function mainlandPhone(value) {
  const digits = String(value ?? "").replace(/[\s-]/g, "");
  const number = /^(?:(?:\+|00)?86)?(1[3-9]\d{9})$/.exec(digits)?.[1];
  return number ? "+86 " + number : "";
}

export function matchesLogin(user, identity) {
  if (!user?.id || user.is_anonymous) return false;
  if (!identity) return true; // session restore or OAuth
  if (identity.phone) return identity.phone === mainlandPhone(user.phone);
  return !!identity.email && identity.email.toLowerCase() === user.email?.toLowerCase();
}

export async function currentPhone(auth, uid) {
  const { data, error } = await auth.getUser(false);
  const user = data?.user;
  if (error || !matchesLogin(user) || String(user.id) !== uid) throw Error("登录账号已更改");
  return user.phone || "";
}

// Bind to the existing CloudBase identity. Never sign in as the phone's owner here.
export async function requestBinding(auth, uid, phone) {
  if (!phone || phone !== mainlandPhone(phone) || await currentPhone(auth, uid)) throw Error("无法绑定");
  const { data, error } = await auth.updateUser({ phone });
  if (error || !data?.verifyOtp) throw Error("无法发送");
  return async token => {
    if (await currentPhone(auth, uid)) throw Error("手机号已绑定");
    const result = await data.verifyOtp({ phone, token });
    const user = result.data?.user;
    if (result.error || !matchesLogin(user, { phone }) || String(user.id) !== uid) throw Error("未确认绑定");
    return phone;
  };
}
