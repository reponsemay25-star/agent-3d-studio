export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type Primitive =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'plane'
  | 'capsule'
  | 'icosahedron'
  | 'tube'
  | 'lathe'
  | 'extrude'
  | 'custom'
  | 'text'
  | 'group';

export const PRIMITIVES: Primitive[] = [
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'plane',
  'capsule',
  'icosahedron',
  'tube',
  'lathe',
  'extrude',
  'custom',
  'text',
  'group',
];

/** Per-primitive shape controls. All optional; each primitive has its own defaults. */
export type ShapeParams = {
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  radiusTop?: number;
  radiusBottom?: number;
  tube?: number;
  segments?: number;
  length?: number;
  detail?: number;
};

export type Easing =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'step'
  | 'bounce'
  | 'easeInQuad'
  | 'easeOutQuad'
  | 'easeInOutQuad'
  | 'easeInElastic'
  | 'easeOutElastic'
  | 'easeOutBack'
  /** cubic bezier from the keyframe's `curve` */
  | 'custom';

export const EASINGS: Easing[] = [
  'linear',
  'easeIn',
  'easeOut',
  'easeInOut',
  'step',
  'bounce',
  'easeInQuad',
  'easeOutQuad',
  'easeInOutQuad',
  'easeInElastic',
  'easeOutElastic',
  'easeOutBack',
  'custom',
];

/** 'pbr' exports to glTF; 'unlit' exports as KHR_materials_unlit; toon/hologram are studio shaders. */
export type ShaderKind = 'pbr' | 'unlit' | 'toon' | 'hologram';

export const SHADERS: ShaderKind[] = ['pbr', 'unlit', 'toon', 'hologram'];

export type Material = {
  /** hex color, e.g. "#ff8844" */
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
  flatShading: boolean;
  wireframe: boolean;
  shader: ShaderKind;
  /** 0..1 physical transmission — glass, water */
  transmission: number;
  /** refraction thickness in world units */
  thickness: number;
  /** index of refraction, 1..2.5 */
  ior: number;
  /** 0..1 clearcoat sheen */
  clearcoat: number;
  /** strength of the environment reflection */
  envMapIntensity: number;
  /** stored asset (image) used as the colour map */
  mapAssetId: string | null;
  /** uv repeat for the colour map */
  mapRepeat: number;
  /** procedural map when no image is set */
  procedural: ProceduralTexture | null;
};

export type ProceduralTexture =
  | 'checker'
  | 'grid'
  | 'noise'
  | 'wood'
  | 'marble'
  | 'brushed'
  | 'dots'
  | 'stripes';

export const PROCEDURAL_TEXTURES: ProceduralTexture[] = [
  'checker',
  'grid',
  'noise',
  'wood',
  'marble',
  'brushed',
  'dots',
  'stripes',
];

/** Hand-authored mesh for the `custom` primitive: triangles as index triples. */
export type CustomMesh = { vertices: Vec3[]; indices: Vec3[] };

export type SceneObject = {
  id: string;
  name: string;
  primitive: Primitive;
  parentId: string | null;
  /** local transform; rotation is in degrees, XYZ order */
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  visible: boolean;
  material: Material;
  params?: ShapeParams;
  /** centreline for `tube` */
  path?: Vec3[];
  /** [radius, y] pairs for `lathe`, or an XY polygon for `extrude` */
  profile?: Vec2[];
  mesh?: CustomMesh;
  /** rounded edges, in world units (box and primitives with an analytic shape) */
  bevel?: number;
  /** 3D text block */
  text?: TextSpec;
  /** rigid-body behaviour when scene physics is on */
  physics?: 'none' | 'static' | 'dynamic';
  /** morph targets driven by the `morph` animation property */
  morphs?: MorphTarget[];
  /** bone this object is rigidly attached to */
  bone?: string | null;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** free-form labels for querying */
  tags?: string[];
};

export type TextSpec = {
  value: string;
  /** cap height in world units */
  size: number;
  /** extrusion depth */
  depth: number;
  /** adds a rounded front edge by meshing the glyphs as a signed distance field */
  bevel: number;
  /** letters per line, 0 = no wrapping */
  wrap: number;
  /** built-in style id (studio, studio-bold, condensed, outline, block, mono, slab…) or "custom:<name>" */
  font?: string;
  /** 100..900, overrides the preset weight */
  weight?: number;
  italic?: boolean;
  /** horizontal stretch, 1 = normal, 0.6 condensed, 1.4 expanded */
  width?: number;
  /** extra cells between letters */
  tracking?: number;
  /** hollow letters */
  outline?: boolean;
  /** drop shadow */
  shadow?: boolean;
  /** glyphs baked from a saved custom font, so every renderer draws the same shapes */
  glyphs?: Record<string, string[]>;
};

/* ------------------------------------------------------------------ 2D */

export type Layer2DKind = 'rect' | 'ellipse' | 'polygon' | 'path' | 'text' | 'image' | 'gradient';

export const LAYER2D_KINDS: Layer2DKind[] = ['rect', 'ellipse', 'polygon', 'path', 'text', 'image', 'gradient'];

export type Blend2D = 'normal' | 'multiply' | 'screen' | 'add';

/**
 * A 2D layer drawn in frame space: 1 unit is half the frame height, (0,0) is the
 * centre. "back" layers render behind the 3D scene (2D backdrop), "front"
 * layers render over it (titles, overlays, vignettes).
 */
export type Layer2D = {
  id: string;
  name: string;
  kind: Layer2DKind;
  depth: 'back' | 'front';
  /** order inside the depth band, higher is nearer the viewer */
  z: number;
  visible: boolean;
  position: Vec2;
  size: Vec2;
  /** degrees, clockwise */
  rotation: number;
  opacity: number;
  color: string;
  stroke: string;
  strokeWidth: number;
  /** corner radius for rect, in frame units */
  radius: number;
  /** polygon / path points in frame units, relative to position */
  points: Vec2[];
  imageAssetId: string | null;
  text: TextSpec | null;
  blend: Blend2D;
  shadow: boolean;
  tags?: string[];
};

export type TransitionKind = 'none' | 'fade' | 'wipe' | 'iris' | 'slide' | 'checker';

export const TRANSITIONS: TransitionKind[] = ['none', 'fade', 'wipe', 'iris', 'slide', 'checker'];

export type CompositeSettings = {
  /** what covers the frame during a transition */
  transition: TransitionKind;
  direction: 'left' | 'right' | 'up' | 'down';
  /** seconds into the active clip where the transition starts */
  start: number;
  /** length of the transition in seconds */
  duration: number;
  /** colour of the wipe / fade cover */
  color: string;
};


/** A named deformation. `delta` displaces vertices, `scale` squashes the object. */
export type MorphTarget = {
  name: string;
  delta?: Vec3[];
  scale?: Vec3;
};

export type ParticleSystem = {
  id: string;
  name: string;
  count: number;
  position: Vec3;
  spread: Vec3;
  color: string;
  size: number;
  speed: number;
  gravity: number;
  /** drift applied per second */
  wind: Vec3;
  /** seconds a particle lives before respawning, 0 = forever */
  life: number;
  shape: 'box' | 'sphere' | 'disc';
  additive: boolean;
};

export type PhysicsSettings = {
  enabled: boolean;
  gravity: number;
  bounce: number;
  friction: number;
};

export type AudioTrack = {
  id: string;
  name: string;
  assetId: string | null;
  start: number;
  duration: number;
  volume: number;
};

export type TimelineEvent = {
  id: string;
  time: number;
  name: string;
  payload?: string;
};

export type SceneComment = {
  id: string;
  text: string;
  author: string;
  objectId: string | null;
  time: number;
  resolved: boolean;
  createdAt: number;
};

export type Bone = {
  name: string;
  parent: string | null;
  /** local offset from the parent bone */
  position: Vec3;
  rotation: Vec3;
  /** visual length of the bone */
  length: number;
};

export type Skeleton = {
  id: string;
  name: string;
  bones: Bone[];
  /** last IK solve, useful for the UI */
  ik?: { chain: string[]; target: Vec3; iterations: number } | null;
};

export type AnimationState = {
  name: string;
  clipId: string;
  /** 0..1 blend weight; the viewer normalises all active weights */
  weight: number;
  loop: boolean;
};

export type CameraSettings = {
  position: Vec3;
  target: Vec3;
  fov: number;
  /** depth of field focus distance, 0 = auto */
  focus: number;
};

export type PostSettings = {
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  dof: boolean;
  dofAperture: number;
  motionBlur: boolean;
  motionBlurDamp: number;
  vignette: number;
  /** 0..1 desaturate + cool down unused areas */
  grade: number;
};

export type QualitySettings = {
  shadows: boolean;
  softShadows: boolean;
  shadowMapSize: 512 | 1024 | 2048 | 4096;
  pixelRatio: number;
  antialias: boolean;
  /** fog + distance culling preview */
  cullDistance: number;
};

export type HdriPreset = 'studio' | 'sunset' | 'forest' | 'night' | 'white' | 'none';

export const HDRI_PRESETS: HdriPreset[] = ['studio', 'sunset', 'forest', 'night', 'white', 'none'];

export type TrackProperty =
  | 'position'
  | 'rotation'
  | 'scale'
  | 'color'
  | 'opacity'
  | 'visible'
  | 'emissive'
  | 'emissiveIntensity'
  | 'metalness'
  | 'roughness'
  | 'transmission'
  | 'morph'
  | 'target'
  | 'fov';

export const TRACK_PROPERTIES: TrackProperty[] = [
  'position',
  'rotation',
  'scale',
  'color',
  'opacity',
  'visible',
  'emissive',
  'emissiveIntensity',
  'metalness',
  'roughness',
  'transmission',
  'morph',
  'target',
  'fov',
];

export type KeyframeValue = Vec3 | number | string | boolean;

export type Keyframe = {
  time: number;
  value: KeyframeValue;
  easing: Easing;
  /** cubic bezier control points for easing "custom": [x1, y1, x2, y2] */
  curve?: [number, number, number, number];
};

export type Track = { objectId: string; property: TrackProperty; keyframes: Keyframe[] };

export type Clip = {
  id: string;
  name: string;
  /** seconds */
  duration: number;
  loop: 'repeat' | 'once';
  tracks: Track[];
};

export type LightType = 'point' | 'directional' | 'spot' | 'ambient';

export const LIGHT_TYPES: LightType[] = ['point', 'directional', 'spot', 'ambient'];

export type SceneLight = {
  id: string;
  name: string;
  type: LightType;
  color: string;
  intensity: number;
  position: Vec3;
  /** aim point for directional/spot lights */
  target: Vec3;
  /** point/spot falloff radius, 0 = infinite */
  distance: number;
  /** spot cone in degrees */
  angle: number;
  penumbra: number;
  castShadow: boolean;
};

export type SceneSettings = {
  background: string;
  backgroundTop: string;
  ground: boolean;
  groundColor: string;
  grid: boolean;
  gridColor: string;
  /** 0..1 hemisphere fill */
  ambient: number;
  /** 0..3 key light */
  keyLight: number;
  /** tone mapping exposure */
  exposure: number;
  fog: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  /** last applied environment preset, for the UI */
  environment: string;
};

export type Scene = {
  version: 1;
  revision: number;
  name: string;
  settings: SceneSettings;
  objects: SceneObject[];
  clips: Clip[];
  lights: SceneLight[];
  camera: CameraSettings;
  post: PostSettings;
  quality: QualitySettings;
  hdri: { preset: HdriPreset; intensity: number };
  particles: ParticleSystem[];
  physics: PhysicsSettings;
  audio: AudioTrack[];
  events: TimelineEvent[];
  comments: SceneComment[];
  skeletons: Skeleton[];
  states: AnimationState[];
  /** set when a client is playing a state machine, exported with the scene */
  activeState: string | null;
  /** 2D layers, drawn behind and in front of the 3D scene */
  layers2d: Layer2D[];
  /** transition / wipe settings for cutting between 2D and 3D looks */
  composite: CompositeSettings;
};

export type MaterialPatch = Partial<Material>;

export type ObjectInput = {
  primitive: Primitive;
  name?: string;
  parentId?: string | null;
  position?: number[];
  rotation?: number[];
  scale?: number[];
  visible?: boolean;
  params?: ShapeParams;
  path?: number[][];
  profile?: number[][];
  mesh?: { vertices: number[][]; indices: number[][] };
  /** nested parts, created as children of this object */
  children?: ObjectInput[];
  bevel?: number;
  text?: Partial<TextSpec> | string;
  physics?: 'none' | 'static' | 'dynamic';
  morphs?: MorphTarget[];
  bone?: string | null;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tags?: string[];
  transmission?: number;
  thickness?: number;
  ior?: number;
  clearcoat?: number;
  envMapIntensity?: number;
  mapAssetId?: string | null;
  mapRepeat?: number;
  procedural?: ProceduralTexture | null;
  color?: string;
  metalness?: number;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  flatShading?: boolean;
  wireframe?: boolean;
  shader?: ShaderKind;
};

export type ObjectPatch = {
  name?: string;
  parentId?: string | null;
  position?: number[];
  rotation?: number[];
  scale?: number[];
  visible?: boolean;
  params?: ShapeParams;
  path?: number[][];
  profile?: number[][];
  mesh?: { vertices: number[][]; indices: number[][] };
  bevel?: number;
  text?: Partial<TextSpec> | string;
  physics?: 'none' | 'static' | 'dynamic';
  morphs?: MorphTarget[];
  bone?: string | null;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tags?: string[];
  material?: MaterialPatch;
};

export type LightInput = {
  type: LightType;
  name?: string;
  color?: string;
  intensity?: number;
  position?: number[];
  target?: number[];
  distance?: number;
  angle?: number;
  penumbra?: number;
  castShadow?: boolean;
};

export type LightPatch = Partial<Omit<LightInput, 'type'>>;

export type KeyframeInput = {
  time: number;
  value: number[] | number | string | boolean;
  easing?: Easing;
  curve?: [number, number, number, number];
};

export type Op =
  | { type: 'add_object'; object: ObjectInput }
  | { type: 'update_object'; id: string; patch: ObjectPatch }
  | { type: 'delete_object'; id: string }
  | { type: 'add_clip'; name?: string; duration?: number; loop?: 'repeat' | 'once' }
  | {
      type: 'update_clip';
      id: string;
      patch: { name?: string; duration?: number; loop?: 'repeat' | 'once' };
    }
  | { type: 'delete_clip'; id: string }
  | { type: 'delete_track'; clipId: string; objectId: string; property: TrackProperty }
  | {
      type: 'set_track';
      clipId: string;
      objectId: string;
      property: TrackProperty;
      keyframes: KeyframeInput[];
      /** merge into the existing keys instead of replacing the track */
      append?: boolean;
    }
  | { type: 'set_settings'; patch: Partial<SceneSettings> }
  | { type: 'set_environment'; preset: string; patch?: Partial<SceneSettings> }
  | { type: 'add_light'; light: LightInput }
  | { type: 'update_light'; id: string; patch: LightPatch }
  | { type: 'delete_light'; id: string }
  | { type: 'set_name'; name: string }
  | { type: 'set_camera'; patch: Partial<CameraSettings> }
  | { type: 'set_post'; patch: Partial<PostSettings> }
  | { type: 'set_quality'; patch: Partial<QualitySettings> }
  | { type: 'set_hdri'; preset: HdriPreset; intensity?: number }
  | { type: 'set_physics'; patch: Partial<PhysicsSettings> }
  | { type: 'add_particles'; system: Partial<ParticleSystem> & { color?: string } }
  | { type: 'update_particles'; id: string; patch: Partial<ParticleSystem> }
  | { type: 'delete_particles'; id: string }
  | { type: 'add_audio'; audio: Partial<AudioTrack> }
  | { type: 'update_audio'; id: string; patch: Partial<AudioTrack> }
  | { type: 'delete_audio'; id: string }
  | { type: 'add_event'; event: Partial<TimelineEvent> }
  | { type: 'delete_event'; id: string }
  | { type: 'add_layer2d'; layer: Partial<Layer2D> }
  | { type: 'update_layer2d'; id: string; patch: Partial<Layer2D> }
  | { type: 'delete_layer2d'; id: string }
  | { type: 'set_composite'; patch: Partial<CompositeSettings> }
  | { type: 'add_comment'; comment: Partial<SceneComment> }
  | { type: 'update_comment'; id: string; patch: Partial<SceneComment> }
  | { type: 'delete_comment'; id: string }
  | { type: 'set_skeletons'; skeletons: Skeleton[] }
  | { type: 'set_states'; states: AnimationState[] }
  | { type: 'set_morphs'; id: string; morphs: MorphTarget[] }
  | { type: 'set_objects'; objects: SceneObject[] };

export const DEFAULT_MATERIAL: Material = {
  color: '#9aa8bb',
  metalness: 0.15,
  roughness: 0.45,
  emissive: '#000000',
  emissiveIntensity: 0,
  opacity: 1,
  flatShading: false,
  wireframe: false,
  shader: 'pbr',
  transmission: 0,
  thickness: 0,
  ior: 1.5,
  clearcoat: 0,
  envMapIntensity: 1,
  mapAssetId: null,
  mapRepeat: 1,
  procedural: null,
};

export const DEFAULT_SETTINGS: SceneSettings = {
  background: '#0b0d10',
  backgroundTop: '#16202c',
  ground: true,
  groundColor: '#0e1319',
  grid: true,
  gridColor: '#41536a',
  ambient: 0.55,
  keyLight: 1.8,
  exposure: 1.05,
  fog: false,
  fogColor: '#0b0d10',
  fogNear: 10,
  fogFar: 55,
  environment: 'studio',
};

export const DEFAULT_LIGHT: Omit<SceneLight, 'id' | 'name' | 'type'> = {
  color: '#ffffff',
  intensity: 3,
  position: [2, 4, 2],
  target: [0, 0, 0],
  distance: 0,
  angle: 35,
  penumbra: 0.4,
  castShadow: true,
};

/** Named environments the agent (or the UI) can apply in one operation. */
export const ENVIRONMENTS: Record<string, Partial<SceneSettings>> = {
  studio: {
    background: '#0b0d10',
    backgroundTop: '#1a2330',
    groundColor: '#0e1319',
    gridColor: '#41536a',
    grid: true,
    ground: true,
    ambient: 0.55,
    keyLight: 1.8,
    exposure: 1.05,
    fog: false,
    fogColor: '#0b0d10',
    fogNear: 10,
    fogFar: 55,
  },
  sunset: {
    background: '#1b0f16',
    backgroundTop: '#ff8a4c',
    groundColor: '#241318',
    gridColor: '#8a4a3a',
    grid: true,
    ground: true,
    ambient: 0.4,
    keyLight: 2.6,
    exposure: 1.15,
    fog: true,
    fogColor: '#3b1d20',
    fogNear: 8,
    fogFar: 42,
  },
  night: {
    background: '#04060d',
    backgroundTop: '#0c1730',
    groundColor: '#070a12',
    gridColor: '#2b3d5c',
    grid: true,
    ground: true,
    ambient: 0.22,
    keyLight: 0.7,
    exposure: 1.35,
    fog: true,
    fogColor: '#050914',
    fogNear: 9,
    fogFar: 40,
  },
  void: {
    background: '#05060a',
    backgroundTop: '#0a0f18',
    groundColor: '#05070c',
    grid: false,
    ground: false,
    ambient: 0.5,
    keyLight: 2,
    exposure: 1.1,
    fog: false,
    fogColor: '#05060a',
    fogNear: 10,
    fogFar: 50,
  },
};

export const ENVIRONMENT_NAMES = Object.keys(ENVIRONMENTS);

export const DEFAULT_CAMERA: CameraSettings = {
  position: [5.2, 3.6, 6.4],
  target: [0, 0.9, 0],
  fov: 42,
  focus: 0,
};

export const DEFAULT_POST: PostSettings = {
  bloom: false,
  bloomStrength: 0.55,
  bloomRadius: 0.4,
  bloomThreshold: 0.82,
  dof: false,
  dofAperture: 0.0025,
  motionBlur: false,
  motionBlurDamp: 0.72,
  vignette: 0.18,
  grade: 0.12,
};

export const DEFAULT_QUALITY: QualitySettings = {
  shadows: true,
  softShadows: true,
  shadowMapSize: 2048,
  pixelRatio: 2,
  antialias: true,
  cullDistance: 120,
};

export const DEFAULT_PHYSICS: PhysicsSettings = {
  enabled: false,
  gravity: -9.8,
  bounce: 0.35,
  friction: 0.65,
};
