// src/js/swipe.js
/**
 * Touch-based swipe detection for action items.
 * Handles left/right swipes and prevents vertical scroll interference.
 */
class SwipeHandler {
  constructor(element, onSwipeLeft, onSwipeRight, threshold = 60) {
    this.element = element;
    this.onSwipeLeft = onSwipeLeft;
    this.onSwipeRight = onSwipeRight;
    this.threshold = threshold;
    this.startX = 0;
    this.startY = 0;
    this.isDragging = false;
    this.handled = false;

    this.handleTouchStart = this.handleTouchStart.bind(this);
    this.handleTouchMove = this.handleTouchMove.bind(this);
    this.handleTouchEnd = this.handleTouchEnd.bind(this);

    element.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    element.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    element.addEventListener('touchend', this.handleTouchEnd);
  }

  handleTouchStart(e) {
    this.startX = e.touches[0].clientX;
    this.startY = e.touches[0].clientY;
    this.isDragging = true;
    this.handled = false;
  }

  handleTouchMove(e) {
    if (!this.isDragging || this.handled) return;
    const dx = e.touches[0].clientX - this.startX;
    const dy = e.touches[0].clientY - this.startY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) {
      e.preventDefault(); // Prevent vertical scroll during horizontal swipe
    }
  }

  handleTouchEnd(e) {
    if (!this.isDragging || this.handled) return;
    this.isDragging = false;
    const dx = e.changedTouches[0].clientX - this.startX;
    const dy = e.changedTouches[0].clientY - this.startY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > this.threshold) {
      if (dx > 0) {
        this.onSwipeRight();
      } else {
        this.onSwipeLeft();
      }
      this.handled = true;
    }
  }

  destroy() {
    this.element.removeEventListener('touchstart', this.handleTouchStart);
    this.element.removeEventListener('touchmove', this.handleTouchMove);
    this.element.removeEventListener('touchend', this.handleTouchEnd);
  }
}
