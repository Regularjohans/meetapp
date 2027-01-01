// One accessible set of pills, with short visual buffers at either end.
// Touch keeps native scrolling; mouse dragging and wheel input move the same strip.
export function wrapStripPosition(position, start, width) {
  if (!(width > 0)) return start;
  return start + ((position - start) % width + width) % width;
}

export function stripWheelDelta(event, viewportWidth) {
  if (event.ctrlKey || event.metaKey) return 0;
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  return delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportWidth : 1);
}

export function stripScrollDelta(previous, current, width) {
  const delta = current - previous;
  return width > 0 && Math.abs(delta) > width / 2 ? delta - Math.sign(delta) * width : delta;
}

export function nearestStripItem(centers, position, width) {
  let nearest = { index: -1, delta: 0 };
  if (!(width > 0)) return nearest;
  centers.forEach((center, index) => {
    const delta = wrapStripPosition(center - position + width / 2, 0, width) - width / 2;
    if (nearest.index < 0 || Math.abs(delta) < Math.abs(nearest.delta)) nearest = { index, delta };
  });
  return nearest;
}

export function mountLoopingCategoryStrip(scroller, { signal, offset = 0, onScroll = () => {} } = {}) {
  const content = scroller.querySelector('[data-loop-content]');
  const sourceItems = [...content.children];
  let items = [...sourceItems];
  const before = document.createElement('div');
  const after = document.createElement('div');
  for (const buffer of [before, after]) {
    buffer.className = 'discovery-interest-cycle';
    buffer.setAttribute('aria-hidden', 'true');
    buffer.dataset.loopCopy = '';
  }
  scroller.prepend(before);
  scroller.append(after);
  let start = 0;
  let width = 0;
  let viewportWidth = 0;
  let logicalOffset = offset;
  let activeIndex = 0;
  let pointer = null;
  let dragged = false;
  let suppressClick = false;
  let resizeFrame = 0;
  let momentumFrame = 0;
  let velocity = 0;
  let settleTimer = 0;
  let snapFrame = 0;
  let touching = false;
  let centers = [];
  let measuredItems = [];
  let centeredIndex = -1;
  let centeredItems = [];
  let tappedIndex = -1;
  let pendingAnchor;
  let pendingCenter = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  items.forEach((item, index) => {
    item.dataset.loopIndex = index;
    item.tabIndex = index === activeIndex ? 0 : -1;
  });

  function stopMomentum() {
    cancelAnimationFrame(momentumFrame);
    momentumFrame = 0;
    velocity = 0;
  }
  function stopSettling(keepTappedTarget = false) {
    clearTimeout(settleTimer);
    cancelAnimationFrame(snapFrame);
    snapFrame = 0;
    if (!keepTappedTarget) { tappedIndex = -1; pendingCenter = null; }
  }
  function paintCenter() {
    const nearest = items.length === 1 ? { index: 0 } : nearestStripItem(centers, logicalOffset + scroller.clientWidth / 2, width);
    const sourceIndex = nearest.index < 0 ? -1 : Number(items[nearest.index].dataset.loopIndex);
    if (sourceIndex === centeredIndex) return;
    centeredItems.forEach(item => item.classList.remove('is-centered'));
    centeredIndex = sourceIndex;
    centeredItems = centeredIndex < 0 ? [] : [...scroller.querySelectorAll(`[data-loop-index="${centeredIndex}"]`)];
    centeredItems.forEach(item => item.classList.add('is-centered'));
  }
  function scheduleSettle() {
    clearTimeout(settleTimer);
    if (!scroller.clientWidth) return;
    settleTimer = setTimeout(settle, 140);
  }
  function settle() {
    if (signal?.aborted || !scroller.isConnected || !scroller.clientWidth || items.length < 2 || pointer || touching || momentumFrame || snapFrame) return;
    const position = logicalOffset + scroller.clientWidth / 2;
    const { delta } = nearestStripItem(tappedIndex < 0 ? centers : [centers[tappedIndex]], position, width);
    if (Math.abs(delta) < 0.5) { tappedIndex = -1; return; }
    if (reducedMotion.matches) { moveBy(delta, false); tappedIndex = -1; return; }
    const began = performance.now();
    let moved = 0;
    function step(now) {
      if (signal?.aborted || !scroller.isConnected || !scroller.clientWidth) return stopSettling();
      const progress = Math.min(1, (now - began) / 180);
      const distance = delta * (1 - Math.pow(1 - progress, 3));
      moveBy(distance - moved, false);
      moved = distance;
      if (progress < 1) snapFrame = requestAnimationFrame(step);
      else { snapFrame = 0; tappedIndex = -1; }
    }
    snapFrame = requestAnimationFrame(step);
  }
  function normalize(allowSettle = true) {
    // Collapsing a parent can clear scrollLeft; retain the last visible offset.
    if (signal?.aborted || !scroller.isConnected || !scroller.clientWidth) return;
    if (items.length < 2) {
      logicalOffset = 0;
      scroller.scrollLeft = 0;
      paintCenter();
      onScroll(0);
      return;
    }
    if (!width) return;
    const current = scroller.scrollLeft;
    // Scroll positions may be rounded to device pixels at a fractional seam.
    const target = Math.abs(current - start) < 1 || Math.abs(current - start - width) < 1
      ? start : wrapStripPosition(current, start, width);
    if (Math.abs(target - current) > 0.5) scroller.scrollLeft = target;
    const nextOffset = target - start;
    logicalOffset = nextOffset;
    paintCenter();
    onScroll(logicalOffset);
    if (allowSettle && !snapFrame) scheduleSettle();
  }
  function moveBy(delta, allowSettle = true) {
    if (!scroller.clientWidth || items.length < 2) return;
    scroller.scrollLeft = wrapStripPosition(scroller.scrollLeft + delta, start, width);
    normalize(allowSettle);
  }
  function fillBuffer(buffer, fromEnd) {
    const clones = [];
    let covered = 0;
    const gap = parseFloat(getComputedStyle(content).columnGap) || 0;
    // Two view widths leave room for a fast native touch fling at the seam.
    while (items.length > 1 && covered < scroller.clientWidth * 2) {
      const index = fromEnd ? (items.length - 1 - clones.length % items.length) : clones.length % items.length;
      const original = items[index];
      const clone = original.cloneNode(true);
      clone.tabIndex = -1;
      clone.removeAttribute('id');
      clone.classList.remove('is-centered');
      clones.push(clone);
      covered += original.offsetWidth + gap;
      if (covered === 0) break;
    }
    buffer.replaceChildren(...(fromEnd ? clones.reverse() : clones));
  }
  function scrollAnchor(available = items) {
    if (!measuredItems.length || !available.length) return null;
    if (measuredItems.length === 1) return available.includes(measuredItems[0]) ? { item: measuredItems[0], delta: 0 } : null;
    // Availability can change several times while the collapsed wheel is unmeasured.
    const candidates = measuredItems.map((item, index) => ({ item, center: centers[index] }))
      .filter(candidate => available.includes(candidate.item));
    const nearest = nearestStripItem(candidates.map(candidate => candidate.center), logicalOffset + viewportWidth / 2, width);
    return nearest.index < 0 ? null : { item: candidates[nearest.index].item, delta: nearest.delta };
  }
  function measure() {
    if (signal?.aborted || !scroller.isConnected || !scroller.clientWidth) return;
    const focusedIndex = items.indexOf(document.activeElement);
    if (focusedIndex >= 0 && focusedIndex !== activeIndex) {
      if (items[activeIndex]) items[activeIndex].tabIndex = -1;
      activeIndex = focusedIndex;
      items[activeIndex].tabIndex = 0;
    }
    stopSettling(true);
    const anchor = pendingAnchor === undefined ? scrollAnchor() : pendingAnchor;
    pendingAnchor = undefined;
    viewportWidth = scroller.clientWidth;
    const oldWidth = width;
    before.style.display = after.style.display = items.length < 2 ? 'none' : '';
    content.style.marginInline = items.length === 1 ? 'auto' : '';
    fillBuffer(before, true);
    fillBuffer(after, false);
    width = items.length ? content.getBoundingClientRect().width : 0;
    start = content.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
    centers = items.map(item => item.offsetLeft + item.offsetWidth / 2);
    measuredItems = [...items];
    centeredItems.forEach(item => item.classList.remove('is-centered'));
    centeredItems = [];
    centeredIndex = -1;
    const anchorIndex = anchor ? items.indexOf(anchor.item) : -1;
    if (anchorIndex >= 0) logicalOffset = centers[anchorIndex] - scroller.clientWidth / 2 - anchor.delta;
    else if (oldWidth) logicalOffset = logicalOffset / oldWidth * width;
    scroller.scrollLeft = wrapStripPosition(start + logicalOffset, start, width);
    normalize(false);
    if (pendingCenter) {
      const { item, smooth } = pendingCenter;
      pendingCenter = null;
      const index = items.indexOf(item);
      if (index >= 0) {
        if (!scroller.contains(document.activeElement)) {
          items.forEach((entry, i) => { entry.tabIndex = i === index ? 0 : -1; });
          activeIndex = index;
        }
        if (smooth && !reducedMotion.matches) { tappedIndex = index; settle(); }
        else moveBy(nearestStripItem([centers[index]], logicalOffset + scroller.clientWidth / 2, width).delta, false);
      }
    } else if (tappedIndex >= 0) settle();
  }
  function scheduleMeasure() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(measure);
  }
  function focusItem(index, reveal = true) {
    if (!items.length) return;
    if (items[activeIndex]) items[activeIndex].tabIndex = -1;
    activeIndex = (index + items.length) % items.length;
    const item = items[activeIndex];
    item.tabIndex = 0;
    item.focus({ preventScroll: true });
    if (reveal) {
      const delta = stripScrollDelta(logicalOffset + scroller.clientWidth / 2, centers[activeIndex], width);
      moveBy(delta, false);
    }
  }
  function startMomentum(initialVelocity) {
    stopMomentum();
    if (!scroller.clientWidth || items.length < 2) return;
    if (reducedMotion.matches || Math.abs(initialVelocity) < 0.08) { scheduleSettle(); return; }
    velocity = Math.max(-2.5, Math.min(2.5, initialVelocity));
    let previous = performance.now();
    function step(now) {
      if (signal?.aborted || !scroller.isConnected || !scroller.clientWidth) return stopMomentum();
      const dt = Math.min(32, now - previous);
      previous = now;
      moveBy(velocity * dt);
      velocity *= Math.pow(0.9, dt / 16.67);
      if (Math.abs(velocity) > 0.025) momentumFrame = requestAnimationFrame(step);
      else { stopMomentum(); scheduleSettle(); }
    }
    momentumFrame = requestAnimationFrame(step);
  }

  scroller.addEventListener('scroll', normalize, { signal, passive: true });
  scroller.addEventListener('wheel', event => {
    const delta = stripWheelDelta(event, scroller.clientWidth);
    if (!delta || !width || items.length < 2) return;
    event.preventDefault();
    stopMomentum();
    stopSettling();
    moveBy(delta);
  }, { signal, passive: false });
  // Focus on click, not mousedown: a partly clipped pill must not jump under a drag.
  scroller.addEventListener('mousedown', event => {
    if (event.button === 0) event.preventDefault();
  }, { signal });
  scroller.addEventListener('pointerdown', event => {
    stopMomentum();
    stopSettling();
    suppressClick = false;
    if (event.pointerType === 'touch' || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, lastX: event.clientX, time: performance.now() };
    dragged = false;
  }, { signal });
  scroller.addEventListener('touchstart', () => { touching = true; stopSettling(); }, { signal, passive: true });
  const endTouch = event => {
    touching = Boolean(event.touches.length);
    if (!touching) scheduleSettle();
  };
  window.addEventListener('touchend', endTouch, { signal, passive: true });
  window.addEventListener('touchcancel', endTouch, { signal, passive: true });
  window.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (!dragged && Math.abs(event.clientX - pointer.x) > 6) {
      dragged = true;
      scroller.classList.add('is-dragging');
      scroller.setPointerCapture(event.pointerId);
    }
    if (!dragged) return;
    event.preventDefault();
    const now = performance.now();
    const delta = pointer.lastX - event.clientX;
    velocity = velocity * 0.4 + delta / Math.max(1, now - pointer.time) * 0.6;
    moveBy(delta);
    pointer.lastX = event.clientX;
    pointer.time = now;
  }, { signal });
  function endDrag(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const momentum = performance.now() - pointer.time < 100 ? velocity : 0;
    pointer = null;
    scroller.classList.remove('is-dragging');
    if (scroller.hasPointerCapture(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
    if (dragged) {
      suppressClick = true;
      if (event.type === 'pointerup') startMomentum(momentum);
      else scheduleSettle();
    } else scheduleSettle();
    dragged = false;
  }
  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });
  scroller.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const item = event.target.closest('[data-loop-index]');
    if (item) {
      const index = items.findIndex(original => original.dataset.loopIndex === item.dataset.loopIndex);
      if (index < 0) return;
      stopMomentum();
      stopSettling();
      focusItem(index, false);
      tappedIndex = activeIndex;
      // Let the filter handler update availability before measuring geometry.
      // If the tapped category remains available, center it at its current width.
      scheduleMeasure();
    }
  }, { signal, capture: true });
  scroller.addEventListener('keydown', event => {
    const item = event.target.closest('[data-loop-index]');
    if (!item || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    stopMomentum();
    stopSettling();
    const index = items.findIndex(original => original.dataset.loopIndex === item.dataset.loopIndex);
    if (index < 0) return;
    focusItem(event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : index + (event.key === 'ArrowRight' ? 1 : -1));
  }, { signal });
  const observer = new ResizeObserver(scheduleMeasure);
  observer.observe(scroller);
  observer.observe(content);
  measure();
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(resizeFrame);
    stopMomentum();
    stopSettling();
    if (pointer && scroller.hasPointerCapture(pointer.id)) scroller.releasePointerCapture(pointer.id);
    pointer = null;
    scroller.classList.remove('is-dragging');
  }, { once: true });
  return {
    center(predicate, { smooth = true } = {}) {
      if (signal?.aborted) return;
      const item = items.find(predicate);
      if (!item) return;
      stopMomentum();
      stopSettling();
      pendingCenter = { item, smooth };
      measure();
    },
    refresh() { measure(); },
    setAvailable(predicate) {
      const available = sourceItems.filter(predicate);
      if (available.length === items.length && available.every((item, index) => item === items[index])) return items.length;
      const hadFocus = scroller.contains(document.activeElement);
      const previousActive = items[activeIndex];
      pendingAnchor = scrollAnchor(available);
      stopMomentum();
      stopSettling();
      cancelAnimationFrame(resizeFrame);
      items = available;
      activeIndex = Math.max(0, items.indexOf(items.includes(previousActive) ? previousActive : pendingAnchor?.item));
      sourceItems.forEach(item => { item.tabIndex = -1; });
      if (items[activeIndex]) items[activeIndex].tabIndex = 0;
      content.replaceChildren(...items);
      before.replaceChildren();
      after.replaceChildren();
      measure();
      if (hadFocus) {
        if (items.length) focusItem(activeIndex, false);
        else { scroller.tabIndex = -1; scroller.focus({ preventScroll: true }); }
      }
      if (items.length > 1) scheduleSettle();
      return items.length;
    },
    reset() { stopMomentum(); stopSettling(); logicalOffset = 0; scroller.scrollLeft = start; normalize(false); },
  };
}
