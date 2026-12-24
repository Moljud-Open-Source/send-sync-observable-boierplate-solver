// Turns the configuration made in the page into the list of sends that Edge
// Send imports ("Importar disparos em lote"). No DOM here: this file also runs
// under Node, in the tests.
//
// Each send asks GitHub, on a schedule, for the last commit of a branch or for
// the last release of the observed repository. When the answer changes, it
// starts the Sync workflow of the user's copy (repository_dispatch), handing
// over the commit or the tag it saw as "ref".

export const MODES = ["commit", "release"];
export const UNITS = ["minutes", "hours", "days"];
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/; // a GitHub user or organization
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH = /^[A-Za-z0-9_][A-Za-z0-9._\/-]{0,199}$/;
const SCRIPT = /^[A-Za-z0-9._-]{1,100}$/;
const CREDENTIAL = /^[A-Z][A-Z0-9_]{0,63}$/;

export const DEFAULTS = {
  owner: "",
  credential: "GITHUB_TOKEN",
  every: 15,
  unit: "minutes",
};

/** A send id: only a-z 0-9 - _, up to 128. */
export const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 128);

export function defaultId(item) {
  return slug(`sync-${item.targetRepo || item.repo}`);
}

/** What is wrong with the configuration, as a list of { where, message }. Empty: it can be generated. */
export function problems(config) {
  const found = [];
  const say = (where, message) => found.push({ where, message });
  const enabled = config.items.filter((item) => item.enabled);
  if (enabled.length === 0) say("geral", "Marque ao menos um repositório para acompanhar.");
  if (enabled.length > 200) say("geral", "O Send importa até 200 disparos por arquivo.");
  if (!CREDENTIAL.test(config.credential ?? "")) say("credential", "O nome da credencial usa letras maiúsculas, dígitos e _, começando por letra (ex.: GITHUB_TOKEN).");
  const ids = new Set();
  for (const item of enabled) {
    const where = item.key;
    const owner = (item.targetOwner || config.owner || "").trim();
    if (!NAME.test(owner)) say(where, owner ? `"${owner}" não é um usuário ou organização do GitHub.` : "Informe o usuário ou a organização do GitHub onde está a sua cópia.");
    if (!REPO.test((item.targetRepo || "").trim())) say(where, "Informe o nome do repositório da sua cópia.");
    if (!NAME.test(item.owner ?? "") || !REPO.test(item.repo ?? "")) say(where, "O repositório observado precisa ser dono/nome.");
    if (!SCRIPT.test(item.script ?? "")) say(where, "Informe o script de sync/ (sem .ts) que atualiza a cópia.");
    if (!MODES.includes(item.mode)) say(where, "Escolha entre último commit e release.");
    if (item.mode === "commit" && !BRANCH.test(item.branch ?? "")) say(where, "Informe a branch observada (ex.: main).");
    if (!Number.isInteger(item.every) || item.every < 1 || item.every > 10000) say(where, "O intervalo é um número inteiro, a partir de 1.");
    if (!UNITS.includes(item.unit)) say(where, "A unidade do intervalo é minutos, horas ou dias.");
    const id = item.id || defaultId(item);
    if (!/^[a-z0-9_-]{1,128}$/.test(id)) say(where, "O id do disparo usa a-z, 0-9, - e _, até 128 caracteres.");
    else if (ids.has(id)) say(where, `O id "${id}" está repetido: cada disparo precisa de um id único.`);
    ids.add(id);
    if (owner.toLowerCase() === String(item.owner).toLowerCase() && (item.targetRepo || "").toLowerCase() === String(item.repo).toLowerCase()) {
      say(where, "A cópia é o próprio repositório observado: ele se atualizaria a partir de si mesmo.");
    }
  }
  return found;
}

/** One send, as the body of a POST /sends of Edge Send. */
export function sendFor(item, config) {
  const owner = (item.targetOwner || config.owner).trim();
  const target = `${owner}/${item.targetRepo.trim()}`;
  const source = `${item.owner}/${item.repo}`;
  const token = `Bearer {{${config.credential}}}`;
  const github = { Authorization: token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "edge-send" };
  const release = item.mode === "release";
  // The branch route answers with the commit alone (no list of changed files), so the answer stays small.
  const watch = release
    ? { url: `https://api.github.com/repos/${source}/releases/latest`, field: "tag_name" }
    : { url: `https://api.github.com/repos/${source}/branches/${item.branch.split("/").map(encodeURIComponent).join("/")}`, field: "commit.sha" };
  const payload = { script: item.script, ref: `{{condition.body.${watch.field}}}` };
  if (item.pullRequest) payload.pull_request = true;
  const what = release ? "publica uma nova release" : `recebe um novo commit em ${item.branch}`;
  return {
    id: item.id || defaultId(item),
    comment: `Quando ${source} ${what}, roda o workflow Sync de ${target}${item.pullRequest ? " (abre um pull request)" : ""}.`.slice(0, 500),
    url: `https://api.github.com/repos/${target}/dispatches`,
    method: "POST",
    headers: { ...github, "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "sync", client_payload: payload }),
    recurrence: { every: item.every, unit: item.unit },
    timeout: 30,
    retry: { max_trys: 3, delay: 60, backoff: "exponential" },
    condition: {
      url: watch.url,
      method: "GET",
      headers: github,
      expect: { status: 200, body: [{ field: watch.field, is: "changed" }] },
    },
  };
}

/** The whole file: a list of sends, one per enabled repository. Throws when the configuration has problems. */
export function generate(config) {
  const found = problems(config);
  if (found.length > 0) throw new Error(found.map((problem) => problem.message).join("\n"));
  return config.items.filter((item) => item.enabled).map((item) => sendFor(item, config));
}
