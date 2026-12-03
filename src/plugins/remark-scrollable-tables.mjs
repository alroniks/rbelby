function wrapTables(parent) {
  if (!parent || !Array.isArray(parent.children)) {
    return;
  }

  parent.children = parent.children.map((node) => {
    if (!node) return node;
    if (node.type === 'learnTableScroll') {
      return node;
    }
    if (node.type === 'table') {
      return {
        type: 'learnTableScroll',
        data: {
          hName: 'div',
          hProperties: {
            className: ['learn-table-scroll'],
          },
        },
        children: [node],
      };
    }
    wrapTables(node);
    return node;
  });
}

export function remarkScrollableTables() {
  return function (tree) {
    wrapTables(tree);
  };
}
