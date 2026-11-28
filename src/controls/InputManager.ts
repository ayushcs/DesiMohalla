export class InputManager {
  readonly keys: Record<string, boolean> = {};
  readonly joy = { x: 0, y: 0 };
  jumpPressed = false;

  camYaw = 0;
  camPitch = 0.38;
  camDistance = 8.5;

  private isDraggingCam = false;
  private camPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private joyPointerId: number | null = null;
  private readonly maxJoyRadius = 36;

  constructor(
    canvasEl: HTMLElement,
    joystickZone: HTMLElement,
    joystickBase: HTMLElement,
    joystickStick: HTMLElement,
    jumpBtn: HTMLElement,
    isPlaying: () => boolean,
    isTyping: () => boolean,
    onEnterChat: () => void
  ) {
    // Keyboard
    window.addEventListener("keydown", (e) => {
      if (isTyping()) {
        if (e.key === "Escape") (document.activeElement as HTMLElement)?.blur();
        return;
      }
      if (e.key === "Enter" && isPlaying()) {
        e.preventDefault();
        onEnterChat();
        return;
      }
      if (e.code === "Space" && isPlaying()) {
        this.jumpPressed = true;
      }
      this.keys[e.code] = true;
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    // Camera Drag (multi-touch safe via pointerId)
    canvasEl.addEventListener("pointerdown", (e) => {
      if (!isPlaying() || this.camPointerId !== null) return;
      this.isDraggingCam = true;
      this.camPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (!this.isDraggingCam || e.pointerId !== this.camPointerId) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.0065;
      this.camPitch = Math.max(0.12, Math.min(1.1, this.camPitch + dy * 0.005));
    });

    const releaseCam = (e: PointerEvent) => {
      if (e.pointerId === this.camPointerId) {
        this.isDraggingCam = false;
        this.camPointerId = null;
      }
    };
    window.addEventListener("pointerup", releaseCam);
    window.addEventListener("pointercancel", releaseCam);

    canvasEl.addEventListener(
      "wheel",
      (e) => {
        if (!isPlaying()) return;
        this.camDistance = Math.max(4.5, Math.min(16, this.camDistance + e.deltaY * 0.007));
      },
      { passive: true }
    );

    // Mobile Virtual Joystick
    const updateJoystick = (e: PointerEvent) => {
      const rect = joystickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > this.maxJoyRadius) {
        dx = (dx / dist) * this.maxJoyRadius;
        dy = (dy / dist) * this.maxJoyRadius;
      }
      joystickStick.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy.x = dx / this.maxJoyRadius;
      this.joy.y = dy / this.maxJoyRadius;
    };

    joystickZone.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      joystickZone.setPointerCapture(e.pointerId);
      updateJoystick(e);
    });

    joystickZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.stopPropagation();
      updateJoystick(e);
    });

    const resetJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joy.x = 0;
      this.joy.y = 0;
      joystickStick.style.transform = "translate(0px, 0px)";
    };
    joystickZone.addEventListener("pointerup", resetJoy);
    joystickZone.addEventListener("pointercancel", resetJoy);

    // Mobile Jump Button
    jumpBtn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      this.jumpPressed = true;
    });
  }

  getMoveAxes(): { x: number; z: number; sprint: boolean } {
    let x = this.joy.x;
    let z = this.joy.y;
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) z -= 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) z += 1;
    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) x -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) x += 1;
    const sprint = Boolean(this.keys["ShiftLeft"] || this.keys["ShiftRight"]);
    return { x, z, sprint };
  }

  consumeJump(): boolean {
    const pressed = this.jumpPressed;
    this.jumpPressed = false;
    return pressed;
  }
}
