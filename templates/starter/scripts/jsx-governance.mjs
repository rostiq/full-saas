// Target substantive expressions, not ordinary maps, short conditions or trivial closures.
const transformMethods = new Set(['filter', 'sort', 'toSorted', 'reduce', 'reduceRight', 'flatMap']);
function insideJsxExpression(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'JSXExpressionContainer' || parent.type === 'JSXSpreadAttribute') return true;
    if (parent.type === 'Program') return false;
  }
  return false;
}
export const jsxGovernance = {
  meta: {
    type: 'suggestion', schema: [],
    messages: { extract: 'Extract complex data, transformations or handlers from JSX into a named variable, function or existing abstraction.' },
  },
  create(context) {
    function flag(node, condition) {
      if (condition && insideJsxExpression(node)) context.report({ node, messageId: 'extract' });
    }
    return {
      ArrayExpression(node) { flag(node, node.elements.length >= 4); },
      ObjectExpression(node) { flag(node, node.properties.length >= 4); },
      ConditionalExpression(node) {
        flag(node, node.consequent.type === 'ConditionalExpression' || node.alternate.type === 'ConditionalExpression');
      },
      CallExpression(node) {
        const callee = node.callee;
        flag(node, callee.type === 'MemberExpression' && !callee.computed &&
          callee.property.type === 'Identifier' && transformMethods.has(callee.property.name));
      },
      ArrowFunctionExpression(node) { flag(node, node.body.type === 'BlockStatement' && node.body.body.length > 1); },
      FunctionExpression(node) { flag(node, node.body.body.length > 1); },
    };
  },
};
