export function widget(type, props, ...children) {
  const safeProps = props || {};
  const normalizedChildren = children
    .flat(Infinity)
    .filter((c) => c != null && c !== false && c !== true)
    .map((c) =>
      typeof c === "object"
        ? c
        : { type: "#text", props: { nodeValue: String(c) }, key: null, el: null }
    );

  return {
    type,
    props: {
      ...safeProps,
      children: normalizedChildren,
    },
    key: safeProps.key ?? null,
    el: null,
  };
}

export function createComponent({ state, render, container }) {
  let currentState = { ...state };
  let currentDOM = null;
  let vdom = null;
  let isPending = false;

  function queueUpdate() {
    if (!isPending) {
      isPending = true;
      queueMicrotask(() => {
        isPending = false;
        const nextVDOM = render(currentState, setState);
        currentDOM = reconcile(container, currentDOM, vdom, nextVDOM);
        vdom = nextVDOM;
      });
    }
  }

  function setState(newState) {
    currentState =
      typeof newState === "function"
        ? newState(currentState)
        : { ...currentState, ...newState };
    queueUpdate();
  }

  const nextVDOM = render(currentState, setState);
  currentDOM = reconcile(container, currentDOM, vdom, nextVDOM);
  vdom = nextVDOM;

  return { setState };
}

function reconcile(parent, dom, oldVNode, newVNode) {
  if (newVNode == null) {
    if (dom) dom.remove();
    return null;
  }

  if (newVNode.type === "#text") {
    if (oldVNode && oldVNode.type === "#text" && dom) {
      if (dom.nodeValue !== newVNode.props.nodeValue) {
        dom.nodeValue = newVNode.props.nodeValue;
      }
      newVNode.el = dom;
      return dom;
    }
    const newDom = document.createTextNode(newVNode.props.nodeValue);
    newVNode.el = newDom;
    if (dom) parent.replaceChild(newDom, dom);
    else parent.appendChild(newDom);
    return newDom;
  }

  if (!oldVNode || oldVNode.type !== newVNode.type) {
    const newDom = document.createElement(newVNode.type);
    newVNode.el = newDom;
    updateProps(newDom, {}, newVNode.props);
    newVNode.props.children.forEach((child) =>
      reconcile(newDom, null, null, child)
    );
    if (dom) parent.replaceChild(newDom, dom);
    else parent.appendChild(newDom);
    return newDom;
  }

  newVNode.el = dom;
  updateProps(dom, oldVNode.props || {}, newVNode.props);

  const oldChildren = oldVNode.props.children || [];
  const newChildren = newVNode.props.children || [];
  const oldMatchMap = new Map();

  oldChildren.forEach((child, idx) => {
    const key = child.key != null ? `k_${child.key}` : `i_${idx}`;
    oldMatchMap.set(key, child);
  });

  let lastPlacedNode = null;
  newChildren.forEach((newChild, idx) => {
    const key = newChild.key != null ? `k_${newChild.key}` : `i_${idx}`;
    const matched = oldMatchMap.get(key);
    let childDom = null;

    if (matched) {
      childDom = reconcile(dom, matched.el, matched, newChild);
      oldMatchMap.delete(key);
    } else {
      childDom = reconcile(dom, null, null, newChild);
    }

    if (childDom) {
      newChild.el = childDom;
      const expectedNext = lastPlacedNode
        ? lastPlacedNode.nextSibling
        : dom.firstChild;
      if (childDom !== expectedNext) {
        if (lastPlacedNode) {
          lastPlacedNode.after(childDom);
        } else {
          dom.prepend(childDom);
        }
      }
      lastPlacedNode = childDom;
    }
  });

  oldMatchMap.forEach((unmatchedChild) => {
    if (unmatchedChild.el) unmatchedChild.el.remove();
  });

  return dom;
}

function updateProps(dom, oldProps, newProps) {
  for (const name in oldProps) {
    if (name === "children" || name === "key" || name in newProps) continue;

    if (name.startsWith("on")) {
      const eventName = name.toLowerCase().substring(2);
      dom.removeEventListener(eventName, oldProps[name]);
    } else if (name === "style") {
      dom.removeAttribute("style");
    } else if (name === "class" || name === "className") {
      dom.removeAttribute("class");
    } else if (name in dom) {
      dom[name] = "";
    } else {
      dom.removeAttribute(name);
    }
  }

  for (const name in newProps) {
    if (name === "children" || name === "key" || oldProps[name] === newProps[name]) {
      continue;
    }

    if (name.startsWith("on")) {
      const eventName = name.toLowerCase().substring(2);
      if (oldProps[name]) dom.removeEventListener(eventName, oldProps[name]);
      dom.addEventListener(eventName, newProps[name]);
    } else if (name === "style" && typeof newProps[name] === "object") {
      const oldStyle = oldProps[name] || {};
      for (const styleKey in oldStyle) {
        if (!(styleKey in newProps[name])) {
          dom.style[styleKey] = "";
        }
      }
      Object.assign(dom.style, newProps[name]);
    } else if (name === "class" || name === "className") {
      dom.className = newProps[name] || "";
    } else if (name in dom && typeof dom[name] !== "object") {
      dom[name] = newProps[name] == null ? "" : newProps[name];
    } else if (newProps[name] == null || newProps[name] === false) {
      dom.removeAttribute(name);
    } else {
      dom.setAttribute(name, newProps[name] === true ? "" : String(newProps[name]));
    }
  }
}