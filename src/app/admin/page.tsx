import { redirect } from "next/navigation";
import AdminDashboard from "@/components/AdminDashboard";
import { getAdminUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isSupabaseConfigured()) {
    return (
      <main>
        <section className="card">
          <h2>Supabase не настроен</h2>
          <p className="how">
            Добавь переменные <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> и{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> в настройки проекта.
          </p>
        </section>
      </main>
    );
  }

  const user = await getAdminUser();
  if (!user) {
    redirect("/admin/login");
  }

  return <AdminDashboard />;
}
