// The page: reads the form, keeps it in localStorage and shows the JSON.
import { CATALOG, UPSTREAM_OWNER } from "./catalog.js";
import { DEFAULTS, defaultId, generate, problems, slug } from "./generate.js";

const STORE = "send-sync-config-v1";
const $ = (id) => document.getElementById(id);

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const fromCatalog = (entry) => ({
  key: `${UPSTREAM_OWNER}/${entry.repo}`.toLowerCase(),
  owner: UPSTREAM_OWNER,
  repo: entry.repo,
  script: entry.script,
  title: entry.title,
  about: entry.about,
  custom: false,
  enabled: false,
  mode: "commit",
  branch: "main",
  targetOwner: "",
  targetRepo: entry.repo,
  pullRequest: false,
  every: DEFAULTS.every,
  unit: DEFAULTS.unit,
  id: "",
});

function fresh() {
  return { ...DEFAULTS, items: CATALOG.map(fromCatalog) };
}

function load() {
  const config = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
    if (!saved || typeof saved !== "object") return config;
    for (const key of ["owner", "credential", "every", "unit"]) if (key in saved) config[key] = saved[key];
    const byKey = new Map((saved.items ?? []).map((item) => [item.key, item]));
    // The catalog decides which repositories exist and what they are; the saved choices are laid over it.
    config.items = config.items.map((item) => {
      const mine = byKey.get(item.key);
      byKey.delete(item.key);
      return mine ? { ...item, ...mine, owner: item.owner, repo: item.repo, script: item.script, title: item.title, about: item.about, custom: false } : item;
    });
    for (const item of byKey.values()) if (item.custom) config.items.push({ ...fromCatalog({ repo: item.repo, script: item.script, title: item.title, about: "" }), ...item });
  } catch {
    // A broken or unreadable store: start over.
  }
  return config;
}

let config = load();
const save = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(config));
  } catch {
    // Private mode or a full store: the page still works, it just forgets.
  }
};

const UNIT_LABEL = { minutes: "minutos", hours: "horas", days: "dias" };

function repoCard(item) {
  const change = (patch, redraw = false) => {
    Object.assign(item, patch);
    save();
    if (redraw) drawRepos();
    drawOutput();
  };
  const name = `mode-${item.key}`;
  const radio = (value, title, hint) =>
    h("label", { class: `choice${item.mode === value ? " on" : ""}` },
      h("input", { type: "radio", name, value, checked: item.mode === value, onchange: () => change({ mode: value }, true) }),
      h("span", null, h("b", null, title), h("small", null, hint)));
  const unit = h("select", { ariaLabel: "Unidade", onchange: (event) => change({ unit: event.target.value }) },
    Object.entries(UNIT_LABEL).map(([value, label]) => h("option", { value, selected: item.unit === value }, label)));
  const body = !item.enabled ? null : h("div", { class: "body" },
    h("div", { class: "choices", role: "radiogroup", ariaLabel: "Quando atualizar" },
      radio("commit", "A cada commit", "Sempre o mais novo da branch. Recebe tudo assim que é publicado."),
      radio("release", "Só em releases", "Apenas quando uma release é publicada. Mais estável.")),
    h("div", { class: "grid" },
      h("label", { class: "field" }, h("span", null, "Repositório da sua cópia"),
        h("div", { class: "inline" },
          h("span", { class: "pre mono" }, `${item.targetOwner || config.owner || "dono"}/`),
          h("input", { type: "text", value: item.targetRepo, spellcheck: false, autocomplete: "off", oninput: (event) => change({ targetRepo: event.target.value.trim() }) }))),
      h("div", { class: "field" }, h("span", null, "Verificar"),
        h("div", { class: "inline" }, h("span", { class: "pre" }, "a cada"),
          h("input", { type: "number", min: 1, step: 1, value: item.every, ariaLabel: "Intervalo", oninput: (event) => change({ every: Number(event.target.value) }) }), unit)),
      h("div", { class: "field" }, h("span", null, "Como aplicar"),
        h("label", { class: "check" },
          h("input", { type: "checkbox", checked: item.pullRequest, onchange: (event) => change({ pullRequest: event.target.checked }) }),
          h("span", null, "Abrir um pull request para eu revisar, em vez de commitar direto")))),
    h("details", { class: "advanced" }, h("summary", null, "Avançado"),
      h("div", { class: "grid" },
        h("label", { class: "field" }, h("span", null, "Dono da cópia (se for outro)"),
          h("input", { type: "text", value: item.targetOwner, placeholder: config.owner || "igual ao geral", spellcheck: false, oninput: (event) => change({ targetOwner: event.target.value.trim() }), onchange: () => drawRepos() })),
        item.mode === "commit" && h("label", { class: "field" }, h("span", null, "Branch observada"),
          h("input", { type: "text", value: item.branch, spellcheck: false, oninput: (event) => change({ branch: event.target.value.trim() }) })),
        h("label", { class: "field" }, h("span", null, "Script de sync/"),
          h("input", { type: "text", value: item.script, spellcheck: false, disabled: !item.custom, oninput: (event) => change({ script: event.target.value.trim() }) })),
        h("label", { class: "field" }, h("span", null, "Id do disparo no Send"),
          h("input", { type: "text", value: item.id, placeholder: defaultId(item), spellcheck: false, oninput: (event) => change({ id: slug(event.target.value) }) })))),
    h("ul", { class: "problems", "data-for": item.key }));
  return h("li", { class: `repo${item.enabled ? " on" : ""}` },
    h("div", { class: "row" },
      h("label", { class: "toggle" },
        h("input", { type: "checkbox", checked: item.enabled, onchange: (event) => change({ enabled: event.target.checked }, true) }),
        h("span", null, h("b", null, item.title || item.repo), h("code", null, `${item.owner}/${item.repo}`))),
      item.custom && h("button", { class: "link", type: "button", onclick: () => { config.items = config.items.filter((other) => other !== item); save(); drawRepos(); drawOutput(); } }, "Remover")),
    item.about && h("p", { class: "about" }, item.about),
    body);
}

function drawRepos() {
  $("repos").replaceChildren(...config.items.map(repoCard));
}

let current = "";
function drawOutput() {
  const found = problems(config);
  const general = found.filter((problem) => !config.items.some((item) => item.key === problem.where));
  $("problems").replaceChildren(...general.map((problem) => h("li", null, problem.message)));
  for (const list of document.querySelectorAll("#repos .problems")) {
    list.replaceChildren(...found.filter((problem) => problem.where === list.dataset.for).map((problem) => h("li", null, problem.message)));
  }
  const blocked = found.length - general.length;
  if (blocked > 0) $("problems").append(h("li", null, `Corrija o que está marcado em ${blocked === 1 ? "um repositório" : "alguns repositórios"} acima.`));
  const enabled = config.items.filter((item) => item.enabled);
  current = found.length === 0 ? `${JSON.stringify(generate(config), null, 2)}\n` : "";
  $("output").textContent = current || "O JSON aparece aqui quando a configuração estiver completa.";
  $("output").classList.toggle("empty", !current);
  $("download").disabled = $("copy").disabled = !current;
  $("count").textContent = current ? `${enabled.length} disparo${enabled.length === 1 ? "" : "s"}` : "";
  $("pr-hint").hidden = !enabled.some((item) => item.pullRequest);
  $("cred-name").textContent = config.credential || "GITHUB_TOKEN";
}

function drawGeneral() {
  $("owner").value = config.owner;
  $("credential").value = config.credential;
  $("every").value = config.every;
  $("unit").value = config.unit;
}

$("owner").addEventListener("input", (event) => { config.owner = event.target.value.trim(); save(); drawOutput(); });
$("owner").addEventListener("change", drawRepos);
$("credential").addEventListener("input", (event) => { config.credential = event.target.value.trim().toUpperCase(); save(); drawOutput(); });
$("credential").addEventListener("change", drawGeneral);
$("every").addEventListener("input", (event) => { config.every = Number(event.target.value); save(); });
$("unit").addEventListener("change", (event) => { config.unit = event.target.value; save(); });
$("apply-interval").addEventListener("click", () => {
  for (const item of config.items) Object.assign(item, { every: config.every, unit: config.unit });
  save(); drawRepos(); drawOutput();
});
for (const mode of ["commit", "release"]) {
  $(`all-${mode}`).addEventListener("click", () => {
    for (const item of config.items) item.mode = mode;
    save(); drawRepos(); drawOutput();
  });
}

$("add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const source = form.source.value.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$|\/+$/g, "");
  const [owner, repo, ...rest] = source.split("/");
  form.source.setCustomValidity(!owner || !repo || rest.length > 0 ? "Escreva dono/repositorio." : config.items.some((item) => item.key === source.toLowerCase()) ? "Esse repositório já está na lista." : "");
  if (!form.reportValidity()) return;
  config.items.push({ ...fromCatalog({ repo, script: form.script.value.trim().replace(/^sync\//, "").replace(/\.ts$/, ""), title: repo, about: "" }), key: source.toLowerCase(), owner, custom: true, enabled: true, every: config.every, unit: config.unit });
  form.reset();
  save(); drawRepos(); drawOutput();
});
$("add-form").source.addEventListener("input", (event) => event.target.setCustomValidity(""));

$("download").addEventListener("click", () => {
  const link = h("a", { href: URL.createObjectURL(new Blob([current], { type: "application/json" })), download: "sends-sync.json" });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
$("copy").addEventListener("click", async () => {
  const button = $("copy");
  try {
    await navigator.clipboard.writeText(current);
    button.textContent = "Copiado";
  } catch {
    const range = document.createRange();
    range.selectNodeContents($("output"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    button.textContent = "Selecionado: Ctrl+C";
  }
  setTimeout(() => { button.textContent = "Copiar"; }, 2000);
});
$("reset").addEventListener("click", () => {
  if (!confirm("Apagar toda a configuração feita nesta página?")) return;
  localStorage.removeItem(STORE);
  config = fresh();
  drawGeneral(); drawRepos(); drawOutput();
});

drawGeneral();
drawRepos();
drawOutput();
