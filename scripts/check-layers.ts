// Checks the dependency rule from AGENTS.md: presentation → application → adapters.
//   - application imports from presentation only its own presenter (temporary exception) and never Supabase/Deno.serve;
//   - adapters import neither application nor presentation;
//   - application has no texts for the user (Cyrillic, emoji);
//   - no layer has an HTTP server or a web framework: HTTP belongs to supabase/functions.
// Prints every violation and exits with 1, or prints nothing and exits with 0.

const SRC = new URL("../supabase/src/", import.meta.url);
const violations: string[] = [];

for (const layer of ["adapters", "application", "presentation"]) {
    for (const entry of Deno.readDirSync(new URL(`${layer}/`, SRC))) {
        const path = `supabase/src/${layer}/${entry.name}`;
        const source = Deno.readTextFileSync(new URL(`${layer}/${entry.name}`, SRC));
        const imports = [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]);

        if (layer === "adapters") {
            for (const target of imports.filter((target) => /\.\.\/(application|presentation)\//.test(target))) {
                violations.push(`${path}: adapters must not import ${target}`);
            }
        }

        if (layer === "application") {
            const ownPresenter = `../presentation/${entry.name.replace("-use-case.ts", "-presenter.ts")}`;
            for (const target of imports.filter((target) => target.startsWith("../presentation/"))) {
                if (target !== ownPresenter) violations.push(`${path}: may import only ${ownPresenter}, not ${target}`);
            }
            if (/[А-Яа-яЁё]|😄|⚠️|❌|🤔|👋|💱|🌤|🤓|🐶/.test(source)) {
                violations.push(`${path}: texts for the user belong to the presenter`);
            }
        }

        if (layer === "presentation" && entry.name.endsWith("-presenter.ts")) {
            for (const target of imports.filter((target) => /\.\.\/(application|adapters)\//.test(target))) {
                violations.push(`${path}: a presenter must not import ${target}`);
            }
        }

        if (/Deno\.serve|\bhono\b/i.test(source)) {
            violations.push(`${path}: the HTTP part belongs to the Edge functions`);
        }
    }
}

for (const violation of violations) console.error(violation);
Deno.exit(violations.length > 0 ? 1 : 0);
