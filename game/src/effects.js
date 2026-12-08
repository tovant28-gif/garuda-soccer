// Kick dust, goal confetti, save sparkles, floating calls and the screen
// shake — everything that makes a kick or a goal *feel* like one. The
// world never touches this file: main.js fires the effects from the event
// flags the world reports, and the renderer paints them. No browser APIs
// here either, so a logic test can drive it in plain Node.

export function createEffects(random) {
  const particles = [];
  const texts = [];
  let shakeTime = 0;
  let shakeLength = 0;
  let shakePower = 0;

  function burst(x, y, count, colours, speed, size, life, gravity) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.next() * Math.PI * 2;
      const power = speed * (0.35 + random.next() * 0.65);
      particles.push({
        x, y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power - speed * 0.25,
        size: size * (0.6 + random.next() * 0.8),
        colour: colours[Math.floor(random.next() * colours.length)],
        life: life * (0.6 + random.next() * 0.7),
        maxLife: life,
        gravity,
        spin: (random.next() - 0.5) * 12,
        angle: random.next() * Math.PI * 2,
      });
    }
  }

  return {
    get count() {
      return particles.length;
    },

    // A puff of grass and dust where a boot meets the ball.
    kickDust(x, y, dirX, dirY) {
      burst(x, y, 10, ['#d9f99d', '#a3e635', '#f5f5f0', '#86efac'], 130, 4, 0.45, 260);
      for (let i = 0; i < 4; i += 1) {
        particles.push({
          x, y,
          vx: dirX * (60 + random.next() * 90),
          vy: dirY * (60 + random.next() * 90) - 40,
          size: 3 + random.next() * 3,
          colour: '#e7e5d8',
          life: 0.35, maxLife: 0.35, gravity: 200,
          spin: 0, angle: 0,
        });
      }
    },

    // A shower of team-coloured confetti over the goal that was just scored.
    goalConfetti(x, y, teamColour) {
      burst(x, y, 90, [teamColour, '#ffd60a', '#ffffff', '#f4d35e', teamColour], 320, 6, 1.6, 420);
      burst(x, y, 40, ['#ff6b9d', '#4cc9f0', '#8ac926', '#a06cd5'], 260, 5, 1.3, 380);
    },

    // A bright sparkle where the keeper got a hand to it.
    saveSparkle(x, y) {
      burst(x, y, 16, ['#ffffff', '#fde047', '#bae6fd'], 200, 4, 0.5, 120);
    },

    // Big words that float up and fade, for saves and woodwork.
    floatText(x, y, text, colour) {
      texts.push({ x, y, text, colour, life: 1.1, maxLife: 1.1 });
    },

    // A jolt on goals: the whole frame shudders for a beat.
    shake(power, seconds) {
      shakePower = Math.max(shakePower, power);
      shakeTime = seconds;
      shakeLength = seconds;
    },

    // Current camera offset; the renderer translates by this each frame.
    offset() {
      if (shakeTime <= 0) return { x: 0, y: 0 };
      const fade = shakeTime / shakeLength;
      return {
        x: (random.next() - 0.5) * 2 * shakePower * fade,
        y: (random.next() - 0.5) * 2 * shakePower * fade,
      };
    },

    update(dt) {
      if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const t = texts[i];
        t.life -= dt;
        t.y -= 34 * dt;
        if (t.life <= 0) texts.splice(i, 1);
      }
    },

    draw(ctx) {
      for (const p of particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
        ctx.restore();
      }
      for (const t of texts) {
        const alpha = Math.max(0, t.life / t.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = t.colour;
        ctx.font = 'bold 30px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }
    },
  };
}
