import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { saveProfile } from "../actions";
import { Notice, PageHeader } from "../_ui/ui";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage(props: PageProps<"/admin/profile">) {
  return (
    <Suspense fallback={null}>
      <Profile {...props} />
    </Suspense>
  );
}

async function Profile({ searchParams }: PageProps<"/admin/profile">) {
  const user = await requireCap("read");
  const { done } = await searchParams;
  return (
    <>
      <PageHeader title="Profile" />
      {done === "saved" && <Notice>Profile updated.</Notice>}
      <form action={saveProfile}>
        <h2>Name</h2>
        <table className="adm-form-table">
          <tbody>
            <tr>
              <th scope="row"><label htmlFor="name">Display name</label></th>
              <td><input id="name" type="text" name="name" defaultValue={user.name} required style={{ width: 300, maxWidth: "100%" }} /></td>
            </tr>
            <tr>
              <th scope="row">Email</th>
              <td>
                <input type="email" value={user.email} readOnly style={{ width: 300, maxWidth: "100%" }} />
                <p className="description">Your email is your login and is set by the ADMIN_EMAILS allowlist.</p>
              </td>
            </tr>
          </tbody>
        </table>
        <p><button className="adm-btn adm-btn-primary">Update Profile</button></p>
      </form>
    </>
  );
}
