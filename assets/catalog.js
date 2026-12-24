// The repositories of the ecosystem that are made to be copied (forked) and
// kept up to date. `script` is the name of the file in the copy's sync/ folder
// (without ".ts") that brings new versions of that repository.
export const UPSTREAM_OWNER = "Moljud-Open-Source";

export const CATALOG = [
  { repo: "Chancela", script: "chancela", title: "Chancela", about: "Diretório de usuários, permissões e login único da organização." },
  { repo: "send", script: "send", title: "Edge Send", about: "Requisições HTTPS agendadas, com recorrência e condições (é quem vai observar os repositórios)." },
  { repo: "moljud-research", script: "moljud-research", title: "Moljud Research", about: "Buckets de arquivos classificados por tópicos: backend de pesquisa e blog." },
  { repo: "task-manager", script: "task-manager", title: "Task Manager", about: "Quadro de tarefas: Quadro, Lista e Painel." },
  { repo: "finance-manager", script: "finance-manager", title: "Finance Manager", about: "Financeiro: contas a pagar e receber, conciliação, fluxo de caixa e DRE." },
  { repo: "Business-Card", script: "business-card", title: "Business-Card", about: "Cartões de visita digitais." },
  { repo: "Redoma", script: "redoma", title: "Redoma", about: "O motor/template em que todos são construídos. Marque só se você tem um app próprio feito direto no Redoma." },
];
