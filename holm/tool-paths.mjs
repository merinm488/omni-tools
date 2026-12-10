import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// OmniTools defines each tool as defineTool(category, { path: slug, … }) in meta.ts(x).
// Fail rather than ship a partial allowlist if that convention changes.
export async function listToolPaths(directory) {
  const root = fileURLToPath(directory);
  const paths = [];
  for (const file of await readdir(root, { recursive: true })) {
    if (!/^meta\.tsx?$/.test(basename(file))) continue;
    // Generic calculators are generated from their registered data modules.
    if (file.replaceAll('\\', '/') === 'number/generic-calc/meta.ts') {
      const data = join(root, 'number/generic-calc/data');
      const index = await readFile(join(data, 'index.ts'), 'utf8');
      const imports = [
        ...index.matchAll(/^import \w+ from '\.\/([A-Za-z]+)';$/gm)
      ];
      if (!imports.length) throw new Error('No generic calculators found');
      for (const [, module] of imports) {
        const calculator = await readFile(join(data, module + '.ts'), 'utf8');
        const slug = calculator.match(/^\s*path: '([a-z0-9-]+)',?$/m)?.[1];
        if (!slug)
          throw new Error('Cannot read generic calculator path: ' + module);
        paths.push('number/generic-calc/' + slug);
      }
      continue;
    }
    const source = await readFile(join(root, file), 'utf8');
    const syntax = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const found = [];
    const visit = (node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'defineTool'
      ) {
        const [category, options] = node.arguments;
        const path =
          options &&
          ts.isObjectLiteralExpression(options) &&
          options.properties.find(
            (prop) =>
              ts.isPropertyAssignment(prop) &&
              ts.isIdentifier(prop.name) &&
              prop.name.text === 'path'
          );
        if (
          !category ||
          !ts.isStringLiteral(category) ||
          !path ||
          !ts.isStringLiteral(path.initializer)
        ) {
          throw new Error('Cannot read tool path: ' + file);
        }
        found.push(category.text + '/' + path.initializer.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(syntax);
    if (found.length !== 1)
      throw new Error('Expected exactly one tool in ' + file);
    paths.push(found[0]);
  }
  if (!paths.length || paths.length !== new Set(paths).size)
    throw new Error('Invalid tool path allowlist');
  return paths.sort();
}
