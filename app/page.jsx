import App from "../src/App.tsx";
import { requireAppUser } from "./app-auth.js";

export default async function Home() {
  const user = await requireAppUser();
  return <App key={user.userId} currentUser={{ userId: user.userId, displayName: user.displayName, email: user.email }} />;
}
