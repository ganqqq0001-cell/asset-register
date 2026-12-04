export const workspaceSections = {
  media: {
    title: "媒體監測",
    path: "/media-monitoring",
    sections: [
      { slug: "overview", title: "監測總覽" },
      { slug: "topics", title: "監測主題設定" },
      { slug: "messages", title: "消息詳情" },
    ],
  },
  market: {
    title: "市場研究",
    path: "/market-research",
    sections: [
      { slug: "projects", title: "研究案列表" },
      { slug: "comparison", title: "建案比較" },
      { slug: "transactions", title: "交易明細與來源" },
    ],
  },
} as const;

export type WorkspaceSection = (typeof workspaceSections)[keyof typeof workspaceSections];

export function isWorkspacePath(path: string) {
  return path === "/inventory" || Object.values(workspaceSections).some(({ path: base, sections }) =>
    path === base || sections.some(({ slug }) => path === `${base}/${slug}`),
  );
}
