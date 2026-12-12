"use strict";

{
const H = Hoshikuzu;
const {light} = H.DATA.graphics;
const {tintPhases} = H.DATA.presentation;

function daylight(time, forced) {
  const index = tintPhases.findIndex(phase => phase.name === forced);
  if (index >= 0) return light.phases[index];
  const half = (H.DATA.show.palette?.blendSeconds ?? H.DATA.show.blendSeconds)/2;
  for (let i = 0; i < tintPhases.length-1; i++) {
    const boundary = tintPhases[i].until;
    if (time < boundary-half) return light.phases[i];
    if (time <= boundary+half) {
      const t = Phaser.Math.Easing.Sine.InOut((time-boundary+half)/(2*half));
      const a = light.phases[i], b = light.phases[i+1];
      return {
        angle:Phaser.Math.Linear(a.angle,b.angle,t),
        length:Phaser.Math.Linear(a.length,b.length,t),
        exposure:Phaser.Math.Linear(a.exposure,b.exposure,t),
        color:Phaser.Display.Color.GetColor(
          Phaser.Math.Linear(a.color>>16,b.color>>16,t),
          Phaser.Math.Linear(a.color>>8&255,b.color>>8&255,t),
          Phaser.Math.Linear(a.color&255,b.color&255,t))
      };
    }
  }
  return light.phases.at(-1);
}

function bakeLight(textures) {
  if (textures.exists("workshop-light")) return;
  const size = light.gradientSize, center = size/2;
  const texture = textures.createCanvas("workshop-light",size,size);
  const ctx = texture.getContext();
  const glow = ctx.createRadialGradient(center,center,0,center,center,center);
  for (const [offset,alpha] of light.glowStops) {
    glow.addColorStop(offset,`rgba(255,255,255,${alpha})`);
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,size,size);
  texture.refresh();
}

class WorkshopGrade extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game) {
    super({game,renderTarget:true,fragShader:`
      precision mediump float;
      uniform sampler2D uMainSampler;
      uniform vec3 ambient;
      uniform vec2 direction;
      uniform float exposure;
      uniform float vignette;
      uniform float pulse;
      uniform vec2 framing;
      varying vec2 outTexCoord;
      void main() {
        vec2 uv = outTexCoord - vec2(0.5);
        vec2 sampleUV = uv * (1.0 - framing.x) + vec2(0.5,0.5 + framing.y);
        vec4 source = texture2D(uMainSampler,sampleUV);
        float edge = smoothstep(${light.edgeStart},${light.edgeEnd},dot(uv,uv));
        float side = dot(uv,direction);
        vec3 graded = source.rgb * mix(vec3(1.0),ambient,${light.gradeMix});
        graded *= exposure * (1.0 - edge * vignette) + side * ${light.sideLight};
        graded += (1.0 - source.rgb) * vec3(${light.pulseColor.map(value => value.toFixed(2)).join(",")}) * pulse;
        gl_FragColor = vec4(graded,source.a);
      }`});
  }

  onPreRender() {
    const {state,pulse,cameraCue} = this;
    this.set3f("ambient",(state.color>>16)/255,(state.color>>8&255)/255,(state.color&255)/255);
    this.set2f("direction",Math.cos(state.angle),Math.sin(state.angle));
    this.set1f("exposure",state.exposure);
    this.set1f("vignette",light.vignette);
    this.set1f("pulse",pulse);
    this.set2f("framing",Math.abs(cameraCue)*light.framing,cameraCue*light.pan);
  }
}

class WorkshopLight {
  constructor(scene, camera) {
    this.camera = camera;
    this.sources = [];
    this.shadows = [];
    this.active = false;
    this.webgl = scene.game.renderer.type === Phaser.WEBGL;
    camera.hasPostPipeline = false;
    if (!this.webgl) return;
    bakeLight(scene.textures);
    this.scene = scene;
    try {
      scene.game.renderer.pipelines.addPostPipeline("workshop-grade",WorkshopGrade);
      camera.setPostPipeline("workshop-grade");
      const result = camera.getPostPipeline("workshop-grade");
      const grade = Array.isArray(result) ? result[0] : result;
      if (grade) {
        grade.state = light.phases[0];
        grade.pulse = grade.cameraCue = 0;
        this.grade = grade;
      }
    } catch {
      // The legacy tint and flash are selected via hasPostPipeline.
    }
    camera.hasPostPipeline = !!this.grade;
  }

  addSource(x,y,width,color) {
    if (!this.webgl) return;
    const pool = this.scene.add.image(x,y,"workshop-light").setDisplaySize(width,width*light.groundAspect)
      .setDepth(-6.5).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    const wick = this.scene.add.image(x,y,"workshop-light").setDisplaySize(width*light.wickScale,width*light.wickScale)
      .setDepth(-4.5).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.sources.push({pool,wick,color});
  }

  addShadow(x,y,w,h) {
    if (!this.webgl) return null;
    const {shadow,shadowWidth,shadowHeight,shadowAlpha,castAlpha} = H.DATA.graphics.field;
    const add = (width,height,alpha) => this.scene.add.image(x,y,"workshop-light")
      .setTint(shadow).setDisplaySize(width,height).setAlpha(alpha).setDepth(-7.7);
    const contact = add(w*shadowWidth,h*shadowHeight,shadowAlpha);
    const cast = add(w,h*shadowHeight,castAlpha).setVisible(false);
    this.shadows.push({shadow:cast,contact,x,y,w,h});
    return contact;
  }

  sync(world,forced,quality,cue,cameraCue) {
    const active = !!this.grade && !this.previewDisabled && quality < light.fallbackQuality && !world.visual.reduced;
    this.camera.hasPostPipeline = active;
    if (!active) {
      if (this.active) {
        for (const {pool,wick} of this.sources) {
          pool.setVisible(false);
          wick.setVisible(false);
        }
        for (const {shadow} of this.shadows) shadow.setVisible(false);
        this.active = false;
      }
      return;
    }
    this.active = true;
    const state = daylight(world.time,forced);
    this.grade.state = state;
    this.grade.pulse = cue*light.pulse;
    this.grade.cameraCue = quality === 0 ? cameraCue : 0;
    const night = H.clamp((light.phases[0].exposure-state.exposure)/
      (light.phases[0].exposure-light.phases.at(-1).exposure),0,1);
    for (const [index,{pool,wick,color}] of this.sources.entries()) {
      const tint = world.stage === 2 ? 0x829aff : world.stage === 1 ? 0xff893e : color;
      pool.setTint(tint);
      wick.setTint(tint);
      pool.setVisible(true);
      wick.setVisible(quality === 0);
      const flicker = Math.sin(world.time*light.flickerRate+index)*light.flicker;
      const brightness = Phaser.Math.Linear(light.alphaMin,light.alphaMax,night)+flicker+(world.heat ? 0.12 : 0);
      pool.setAlpha(H.clamp(brightness,light.alphaMin,light.alphaMax));
      wick.setAlpha(light.alphaMin+flicker);
    }
    const cos = Math.cos(state.angle), sin = Math.sin(state.angle);
    for (const {shadow,contact,x,y,w,h} of this.shadows) {
      shadow.setVisible(contact.visible);
      if (!shadow.visible) continue;
      shadow.setPosition(x+cos*w*state.length/2,y+sin*h*state.length/2);
      shadow.setDisplaySize(w*(1+state.length),h*H.DATA.graphics.field.shadowHeight);
    }
  }
}

H.WorkshopLight = WorkshopLight;
H.bakeWorkshopLight = bakeLight;
}
