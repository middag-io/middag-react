/**
 * Which keys of the contract the code of src/ reads, asked of the TypeScript
 * checker: a property counts only when it is the one that the generated types
 * declare. A prop of a component with the same name does not.
 */

import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(import.meta.dirname, "../..");
const TYPES = path.join(ROOT, "src/contracts/generated/types.ts");

/** `Definition.key` of a declaration of the generated types. */
function wireName(declaration: ts.Declaration): string | null {
  if (declaration.getSourceFile().fileName !== TYPES) return null;
  const name = ts.getNameOfDeclaration(declaration);
  if (!name || !(ts.isIdentifier(name) || ts.isStringLiteral(name))) return null;
  for (let node: ts.Node = declaration; node.parent; node = node.parent) {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return `${node.name.text}.${name.text}`;
    }
  }
  return null;
}

export function keysRead(): Set<string> {
  const { config } = ts.readConfigFile(path.join(ROOT, "tsconfig.json"), ts.sys.readFile);
  const { fileNames, options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT);
  const isOurs = (file: string) =>
    file.startsWith(path.join(ROOT, "src/")) && !/\/(generated|examples)\//.test(file);
  const program = ts.createProgram(fileNames.filter(isOurs), { ...options, noEmit: true });
  const checker = program.getTypeChecker();
  const read = new Set<string>();

  const note = (symbol: ts.Symbol | undefined) => {
    if (!symbol) return;
    for (const one of [symbol, ...checker.getRootSymbols(symbol)]) {
      for (const declaration of one.declarations ?? []) {
        const name = wireName(declaration);
        if (name) read.add(name);
      }
    }
  };
  const noteKey = (type: ts.Type, key: string) => {
    for (const one of type.isUnion() ? type.types : [type]) {
      note(checker.getPropertyOfType(one, key));
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      note(checker.getSymbolAtLocation(node.name));
    } else if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) {
      noteKey(checker.getTypeAtLocation(node.expression), node.argumentExpression.text);
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = node.propertyName ?? node.name;
      if (!node.dotDotDotToken && (ts.isIdentifier(name) || ts.isStringLiteral(name))) {
        noteKey(checker.getTypeAtLocation(node.parent), name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  for (const file of program.getSourceFiles()) if (isOurs(file.fileName)) visit(file);
  return read;
}
