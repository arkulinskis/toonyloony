// The parts of three.js the 3D engine (theme/assets/tl-3d.js) uses, as one plain script: window.TL_THREE.
// Add a name here (and run `node tools/3d/bundle.mjs`) before using anything new from three.js.
export {
  WebGLRenderer, WebGLRenderTarget, Scene, Group, Mesh, Points, PerspectiveCamera, OrthographicCamera,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, PlaneGeometry,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshToonMaterial, MeshBasicMaterial, ShaderMaterial, PointsMaterial, ShadowMaterial,
  CanvasTexture, DataTexture, Texture, Color, Vector3, Matrix4, Fog,
  HemisphereLight, DirectionalLight, PointLight, AmbientLight, PMREMGenerator,
  SRGBColorSpace, NoColorSpace, LinearFilter, NearestFilter, LinearMipmapLinearFilter, RedFormat, RGBAFormat,
  PCFShadowMap, DoubleSide, FrontSide, AdditiveBlending, NormalBlending, ACESFilmicToneMapping, NeutralToneMapping, NoToneMapping,
  HalfFloatType, UnsignedByteType,
  // the toy theatre (tl-theatre.js) and nd-stage.js (Raycaster, Vector2 for clicks)
  InstancedMesh, BoxGeometry, SphereGeometry, CylinderGeometry, ExtrudeGeometry, Shape, Vector2, Raycaster, SpotLight, Object3D, Plane, PCFSoftShadowMap
} from 'three';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
