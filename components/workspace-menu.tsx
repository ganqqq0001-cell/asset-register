import Link from "next/link";
import { ArrowLeft, Box, ChartColumn, ChevronRight, Newspaper } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { workspaceSections, type WorkspaceSection } from "@/lib/workspace-sections";

const categories = [
  { ...workspaceSections.media, description: "監測總覽、主題設定與消息詳情", icon: Newspaper, color: "media" },
  { ...workspaceSections.market, description: "研究案、建案比較與交易明細", icon: ChartColumn, color: "market" },
  { title: "財產清冊", path: "/inventory", description: "設備清冊、建檔與異動", icon: Box, color: "asset" },
] as const;

export function WorkspaceMenu({ module, selected }: { module?: WorkspaceSection; selected?: string }) {
  const back = selected ? module?.path : "/";
  return <>
    <header className="topbar portal-topbar">
      <Link href="/" className="brand"><span className="brand-icon"><Box size={22} aria-hidden="true" /></span>工作台首頁</Link>
      <form action={signOut}><button className="btn outline" type="submit">登出</button></form>
    </header>
    <main className="portal-main">
      {module && <Link className="record-back" href={back ?? "/"}>
        <ArrowLeft size={17} aria-hidden="true" />{selected ? `返回${module.title}` : "返回工作台首頁"}
      </Link>}
      <div className="page-heading portal-heading"><div>
        <h1>{selected ?? module?.title ?? "工作台"}</h1>
        {!module && <p>選擇要開啟的類別。</p>}
      </div></div>
      {!module && <nav aria-label="網站類別" className="portal-cards">
        {categories.map(({ title, path, description, icon: Icon, color }) => (
          <Link key={path} href={path} className={`portal-card portal-${color}`}>
            <span className="portal-icon"><Icon size={24} aria-hidden="true" /></span>
            <span className="portal-card-title">{title}</span>
            <span className="portal-card-description">{description}</span>
            <ChevronRight className="portal-arrow" size={20} aria-hidden="true" />
          </Link>
        ))}
      </nav>}
      {module && !selected && <nav aria-label={`${module.title}細項`} className="portal-sections panel">
        {module.sections.map(({ slug, title }) => <Link key={slug} href={`${module.path}/${slug}`}>
          {title}<ChevronRight size={19} aria-hidden="true" />
        </Link>)}
      </nav>}
    </main>
  </>;
}
