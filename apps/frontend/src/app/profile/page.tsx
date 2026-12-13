import { owner } from "@/lib/server";
import { ProfileForm } from "@/ui/editor";
export const metadata = {
  title: "アカウント情報の編集",
  robots: { index: false },
};
export default async function ProfilePage() {
  return (
    <div className="profile-edit">
      <h1>アカウント情報の編集</h1>
      <ProfileForm user={await owner()} />
    </div>
  );
}
