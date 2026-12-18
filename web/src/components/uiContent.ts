import { Comment, Fragment, Text, isVNode, type VNode, type VNodeChild } from 'vue';

export function flatContent(children: VNodeChild[]): VNode[] {
  return children.flatMap((node) => {
    if (!isVNode(node)) return [];
    if (node.type === Fragment && Array.isArray(node.children)) return flatContent(node.children);
    return node.type === Comment || (node.type === Text && !String(node.children ?? '').trim())
      ? []
      : [node];
  });
}
export function contentText(nodes: VNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === Text || typeof node.children === 'string')
        return String(node.children ?? '');
      return Array.isArray(node.children) ? contentText(flatContent(node.children)) : '';
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function splitIcon(nodes: VNode[]) {
  const index = nodes.findIndex((node) => {
    const name = typeof node.type === 'object' ? (node.type as { __name?: string }).__name : '';
    return (
      ['AppIcon', 'InteractionIcon', 'ContentActionIcon'].includes(name ?? '') &&
      typeof node.props?.name === 'string'
    );
  });
  return {
    icon:
      index < 0
        ? undefined
        : nodes[index]!.props!.name === 'arrow' &&
            String(nodes[index]!.props!.class ?? '').includes('rotate-arrow')
          ? 'chevron-left'
          : String(nodes[index]!.props!.name),
    content: index < 0 ? nodes : nodes.filter((_, i) => i !== index),
  };
}
