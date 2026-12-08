// 权限编码自检：
// 1. 源码中引用的权限码必须存在于 PermissionCode 联合类型
// 2. 联合类型中的权限码必须存在于数据库权限种子
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");

const constantsFile = path.join(
  root,
  "src/modules/permissions/constants.ts"
);

const migrationsDir = path.join(root, "cloudbase/migrations");

const permissionPattern = /^[a-z][a-z_]*:[a-z_]+$/;

function parseSource(file, content) {
  return ts.createSourceFile(
    file,
    content,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
}

function readCodesFromUnion() {
  const source = parseSource(
    constantsFile,
    fs.readFileSync(constantsFile, "utf8")
  );

  const codes = new Set();

  function walk(node) {
    if (
      ts.isTypeAliasDeclaration(node) &&
      node.name.text === "PermissionCode"
    ) {
      const union = node.type;

      if (ts.isUnionTypeNode(union)) {
        for (const typeNode of union.types) {
          if (
            ts.isLiteralTypeNode(typeNode) &&
            ts.isStringLiteral(typeNode.literal)
          ) {
            codes.add(typeNode.literal.text);
          }
        }
      }
    }

    ts.forEachChild(node, walk);
  }

  walk(source);

  return codes;
}

function collectReferencedCodes() {
  const codes = new Set();
  const srcDir = path.join(root, "src");

  function visitFile(file) {
    const content = fs.readFileSync(file, "utf8");
    const source = parseSource(file, content);

    function readStringArg(node) {
      if (ts.isStringLiteral(node)) {
        codes.add(node.text);
      }

      if (ts.isArrayLiteralExpression(node)) {
        for (const element of node.elements) {
          if (ts.isStringLiteral(element)) {
            codes.add(element.text);
          }
        }
      }
    }

    function walk(node) {
      // can("users:list") / guard("users:list", ...)
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        ["can", "guard"].includes(node.expression.text) &&
        node.arguments.length > 0
      ) {
        readStringArg(node.arguments[0]);
      }

      // permissionCode: "users:list"
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(source) === "permissionCode"
      ) {
        readStringArg(node.initializer);
      }

      // <RequirePermission code="users:list">
      if (
        ts.isJsxAttribute(node) &&
        node.name.getText(source) === "code" &&
        node.parent?.parent?.openingElement?.tagName?.getText(source) ===
          "RequirePermission"
      ) {
        const initializer = node.initializer;

        if (
          initializer &&
          ts.isStringLiteral(initializer)
        ) {
          codes.add(initializer.text);
        }
      }

      ts.forEachChild(node, walk);
    }

    walk(source);
  }

  function walkDir(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        walkDir(full);
        continue;
      }

      if (/\.(ts|tsx)$/.test(entry.name)) {
        visitFile(full);
      }
    }
  }

  walkDir(srcDir);

  return codes;
}

function readSeedCodes() {
  const codes = new Set();

  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"));

  for (const name of files) {
    const sql = fs.readFileSync(
      path.join(migrationsDir, name),
      "utf8"
    );

    const insertBlocks = sql.match(
      /INSERT INTO public\.permissions[\s\S]*?;/gi
    ) ?? [];

    for (const block of insertBlocks) {
      for (const match of block.matchAll(/'([^']+)'/g)) {
        if (permissionPattern.test(match[1])) {
          codes.add(match[1]);
        }
      }
    }
  }

  return codes;
}

const typeCodes = readCodesFromUnion();
const referencedCodes = collectReferencedCodes();
const seedCodes = readSeedCodes();

const problems = [];

for (const code of referencedCodes) {
  if (!typeCodes.has(code)) {
    problems.push(`源码引用了未定义的权限码：${code}`);
  }
}

for (const code of typeCodes) {
  if (!seedCodes.has(code)) {
    problems.push(`数据库种子缺少权限码：${code}`);
  }
}

if (problems.length > 0) {
  console.error("权限自检失败：");

  for (const problem of problems) {
    console.error(`- ${problem}`);
  }

  process.exit(1);
}

console.log(
  `权限自检通过：${typeCodes.size} 个权限码，源码引用 ${referencedCodes.size} 个。`
);
