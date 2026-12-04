import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountAccessForms, AddAccountForm, ResetPasswordForm } from "@/components/employee-admin-forms";
import { EmployeeAdminError, listEmployees } from "@/lib/employee-admin";
import { authenticatedOwner, employeeLifecycleEnabled } from "@/lib/employee-session";
import { timestamp } from "@/lib/assets";

export const metadata = {
  title: "帳號管理｜智慧財產清冊",
  robots: { index: false, follow: false },
};

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  if (!await authenticatedOwner()) notFound();
  const value = Number((await searchParams).page);
  const page = Number.isSafeInteger(value) && value > 0 ? value : 1;
  const [accounts, lifecycleEnabled] = await Promise.all([
    listEmployees(page).catch((error: unknown) => ({
      error: error instanceof EmployeeAdminError ? error.message : "暫時無法讀取員工帳號。",
    })),
    employeeLifecycleEnabled(),
  ]);

  return <main className="record-page space-y-4">
    <Link className="record-back" href="/inventory">返回財產清冊</Link>
    <div className="page-heading"><div><h1>帳號管理</h1><p>網站擁有者可在這裡建立員工帳號、產生開通連結或重設密碼。</p></div></div>
    <section className="panel" aria-labelledby="add-account">
      <div className="panel-heading"><h2 id="add-account">新增員工帳號</h2></div>
      <AddAccountForm />
    </section>
    <section className="panel" aria-labelledby="employee-accounts">
      <div className="panel-heading"><h2 id="employee-accounts">已開通帳號</h2></div>
      <div className="panel-body">
        {!lifecycleEnabled && <p className="banner warning" role="status">執行員工帳號權限更新後，即可停用、重新啟用或刪除員工帳號。</p>}
        {"error" in accounts ? <p role="alert" className="form-error">{accounts.error}</p> : <>
          {accounts.rows.length ? <ul className="divide-y divide-[#e0e9e3]">
            {accounts.rows.map(({ id, employee, owner, lastSignIn, suspended }) => <li key={id} className="py-3">
              <div className="flex flex-wrap items-center gap-x-2">
                <strong>{employee}</strong>
                <span className={`badge ${owner ? "in-use" : "idle"}`}>{owner ? "網站擁有者" : "員工"}</span>
                {!owner && <span className={`badge ${suspended ? "repair" : "in-use"}`}>{suspended ? "已停用" : "啟用中"}</span>}
                {lastSignIn && <span className="table-sub">最近登入 {timestamp(lastSignIn)}</span>}
              </div>
              <ResetPasswordForm id={id} />
              {lifecycleEnabled && !owner && <AccountAccessForms id={id} employee={employee} suspended={suspended} />}
            </li>)}
          </ul> : <p>本頁沒有已開通的員工帳號。</p>}
          {(page > 1 || accounts.nextPage) && <nav aria-label="帳號分頁" className="form-actions mt-3">
            {page > 1 && <Link className="btn outline" href={`/admin?page=${page - 1}`}>上一頁</Link>}
            {accounts.nextPage && <Link className="btn outline" href={`/admin?page=${page + 1}`}>下一頁</Link>}
          </nav>}
        </>}
      </div>
    </section>
  </main>;
}
