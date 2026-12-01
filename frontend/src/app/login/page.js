import AuthForm from "@/components/AuthForm";
import { privateMetadata } from "@/lib/seo";
export const metadata = privateMetadata("Log in");
export default function Page() {
  return <AuthForm mode="login" />;
}
