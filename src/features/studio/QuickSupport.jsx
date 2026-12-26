import { useCommunity } from "./useCommunity.js";
import { useSupportInfo } from "./useSupportInfo.js";
import SupportHub from "./SupportHub.jsx";

export default function QuickSupport({ user, access, close, go }) {
  const community=useCommunity(user);
  const {info,refresh}=useSupportInfo(community,access,"support");
  return <SupportHub {...{user,community,info,refresh,close,go}}/>;
}
