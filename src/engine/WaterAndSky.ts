import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  exp,
  float,
  length,
  max,
  mix,
  mrt,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { GraphicsQuality, VenuePalette, WeatherPreset } from '../types/pyro';
import { MAX_SHADER_BURST_LIGHTS } from './SceneManager';

type Vec3Uniform = ReturnType<typeof uniform<'vec3'>>;
type ColorUniform = ReturnType<typeof uniform<'color'>>;
type FloatUniform = ReturnType<typeof uniform<'float'>>;

interface BurstUniformSlot {
  pos: Vec3Uniform;
  col: ColorUniform;
  inten: FloatUniform;
}

export class WaterAndSky {
  public readonly group = new THREE.Group();
  private readonly skyMesh: THREE.Mesh;
  private readonly skyMaterial: THREE.MeshBasicNodeMaterial;
  private readonly starPoints: THREE.Points;
  private readonly starMaterial: THREE.PointsNodeMaterial;
  private readonly waterMesh: THREE.Mesh;
  private readonly waterMaterial: THREE.MeshStandardNodeMaterial;

  // Shared TSL Uniforms
  private readonly uTime = uniform(0);
  private readonly uWind = uniform(0.25);
  private readonly uNightDepth = uniform(0.68);
  private readonly uHazeBoost = uniform(1.0);
  private readonly uZenith: ColorUniform;
  private readonly uHorizon: ColorUniform;
  private readonly uGlow: ColorUniform;
  private readonly uFlashColor = uniform(new THREE.Color('#000000'));
  private readonly uFlashIntensity = uniform(0);

  private readonly uStarNightVis = uniform(0.68);

  private readonly uWaterDeep: ColorUniform;
  private readonly uWaterShallow: ColorUniform;
  private readonly uWaterGlow: ColorUniform;
  private readonly uReflectionQuality = uniform(1.0);
  private readonly burstSlots: BurstUniformSlot[] = [];

  constructor(palette: VenuePalette) {
    this.uZenith = uniform(new THREE.Color(palette.skyZenith));
    this.uHorizon = uniform(new THREE.Color(palette.skyHorizon));
    this.uGlow = uniform(new THREE.Color(palette.horizonGlow));

    this.uWaterDeep = uniform(new THREE.Color(palette.waterDeep));
    this.uWaterShallow = uniform(new THREE.Color(palette.waterShallow));
    this.uWaterGlow = uniform(new THREE.Color(palette.horizonGlow));

    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      this.burstSlots.push({
        pos: uniform(new THREE.Vector3(0, -120, 0)),
        col: uniform(new THREE.Color('#000000')),
        inten: uniform(0),
      });
    }

    // 1. Pure TSL Deep Navy-Black FWsim Night Sky Dome (zero grey/violet wash, zero MRT bloom blowout)
    const skyGeo = new THREE.SphereGeometry(6400, 48, 32);
    this.skyMaterial = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    const dir = normalize(positionLocal);
    const h = clamp(dir.y, 0.0, 1.0);
    const twilightZenith = vec3(0.012, 0.022, 0.052);
    const twilightHorizon = vec3(0.052, 0.068, 0.118);

    const zenithCol = mix(twilightZenith, this.uZenith.mul(0.55), this.uNightDepth);
    const horizonCol = mix(twilightHorizon, this.uHorizon.mul(0.62), this.uNightDepth);
    const skyGrad = mix(horizonCol, zenithCol, pow(h, float(0.42)));

    // Restrained urban light-pollution dome behind skyline (-Z) separating tower silhouettes crisply
    const bayFacing = smoothstep(float(-0.35), float(0.85), dir.z.negate());
    const glowBand = exp(h.mul(float(8.2).sub(this.uHazeBoost.mul(1.0))).negate()).mul(
      float(0.28).add(bayFacing.mul(0.36)),
    );
    const urbanDomeHalo = exp(h.mul(float(4.6)).negate()).mul(bayFacing).mul(0.095);
    const urbanDomeCol = mix(this.uGlow, vec3(0.22, 0.36, 0.68), float(0.42)).mul(urbanDomeHalo);
    const horizonGlowCol = this.uGlow.mul(glowBand).mul(this.uHazeBoost.mul(0.44)).add(urbanDomeCol);

    // Subtle procedural drifting night clouds / marine haze using layered trig interference
    const cloudScale = float(1.0).div(h.add(0.24));
    const cx = dir.x.mul(cloudScale).mul(1.9).add(this.uTime.mul(float(0.012).add(this.uWind.mul(0.028))));
    const cz = dir.z.mul(cloudScale).mul(1.9).add(this.uTime.mul(0.007));
    const cloudWaveA = sin(cx.mul(1.4).add(sin(cz.mul(1.1)))).mul(0.5).add(0.5);
    const cloudWaveB = cos(cx.mul(2.9).sub(cz.mul(2.3)).add(this.uTime.mul(0.015))).mul(0.5).add(0.5);
    const cloudDensity = cloudWaveA.mul(0.62).add(cloudWaveB.mul(0.38));
    const cloudMask = smoothstep(float(0.48), float(0.90), cloudDensity)
      .mul(smoothstep(float(0.02), float(0.18), h))
      .mul(float(1.0).sub(smoothstep(float(0.48), float(0.88), h)));

    const cloudTint = mix(horizonCol.mul(1.08), this.uGlow.mul(0.62), bayFacing).add(
      this.uFlashColor.mul(this.uFlashIntensity).mul(0.26),
    );
    const withClouds = mix(skyGrad.add(horizonGlowCol), cloudTint, cloudMask.mul(0.18).mul(this.uHazeBoost));

    // Subtle physically attenuated atmospheric scatter during large aerial bursts
    const skyScatter = exp(h.mul(-3.1)).mul(float(0.28).add(bayFacing.mul(0.62))).mul(this.uFlashIntensity);
    const finalSkyCol = withClouds.add(this.uFlashColor.mul(skyScatter).mul(0.16));

    this.skyMaterial.colorNode = finalSkyCol;
    this.skyMaterial.mrtNode = mrt({ emissive: vec3(0, 0, 0) });

    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.group.add(this.skyMesh);

    // 2. Pure TSL Twinkling Starfield
    const starCount = 1400;
    const starPositions = new Float32Array(starCount * 3);
    const starPhases = new Float32Array(starCount);
    const starColors = new Float32Array(starCount * 3);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.08 + v * 0.92);
      const r = 5600;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      starPhases[i] = Math.random() * Math.PI * 2;

      const tint = Math.random();
      if (tint < 0.25) tmpColor.set('#CFE2FF');
      else if (tint < 0.52) tmpColor.set('#FFF4DF');
      else tmpColor.set('#EAEFFF');
      starColors[i * 3] = tmpColor.r;
      starColors[i * 3 + 1] = tmpColor.g;
      starColors[i * 3 + 2] = tmpColor.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));

    this.starMaterial = new THREE.PointsNodeMaterial({
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const starPhase = attribute('aPhase', 'float');
    const starColAttr = attribute('aColor', 'vec3');
    const twinkle = float(0.55).add(
      sin(this.uTime.mul(float(1.4).add(starPhase.mul(0.25))).add(starPhase.mul(5.0))).mul(0.45),
    );
    const starAltFade = smoothstep(float(280.0), float(1350.0), positionLocal.y);
    const starAlpha = twinkle.mul(mix(float(0.32), float(1.0), this.uStarNightVis)).mul(starAltFade).mul(0.88);

    this.starMaterial.colorNode = starColAttr;
    this.starMaterial.opacityNode = starAlpha;
    this.starMaterial.mrtNode = mrt({ emissive: starColAttr.mul(starAlpha).mul(0.22) });

    this.starPoints = new THREE.Points(starGeo, this.starMaterial);
    this.starPoints.renderOrder = -9;
    this.group.add(this.starPoints);

    // 3. Pure TSL Reflective Shimmering Harbor Water (vast 11.5km bay with deep crisp night reflections)
    const waterGeo = new THREE.PlaneGeometry(11500, 11500, 144, 112);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterMaterial = new THREE.MeshStandardNodeMaterial({
      roughness: 0.09,
      metalness: 0.78,
    });

    // Subtle vertex swell displacement via TSL positionNode
    const wp = positionWorld;
    const waveSpeed = float(0.85).add(this.uWind.mul(0.85));
    const waveAmp = float(0.08).add(this.uWind.mul(0.1));
    const swellA = sin(positionLocal.x.mul(0.075).add(positionLocal.z.mul(0.055)).add(this.uTime.mul(1.15).mul(waveSpeed)));
    const swellB = cos(positionLocal.x.mul(0.14).sub(positionLocal.z.mul(0.11)).sub(this.uTime.mul(1.5).mul(waveSpeed)));
    const displacedPos = vec3(
      positionLocal.x,
      positionLocal.y.add(swellA.mul(waveAmp).add(swellB.mul(waveAmp.mul(0.55)))),
      positionLocal.z,
    );
    this.waterMaterial.positionNode = displacedPos;

    // 6-octave multi-directional analytic wave normal perturbation for crisp shimmering water reflections
    const tS = this.uTime.mul(waveSpeed);
    const rAmp = float(0.88).add(this.uWind.mul(0.68));
    const wx = wp.x;
    const wz = wp.z;

    const dx = cos(wx.mul(0.11).add(wz.mul(0.08)).add(tS.mul(0.72)))
      .mul(0.048)
      .add(sin(wx.mul(0.27).sub(wz.mul(0.21)).sub(tS.mul(1.22))).mul(-0.040))
      .add(cos(wx.mul(0.61).add(wz.mul(0.49)).add(tS.mul(1.85))).mul(0.030))
      .add(sin(wx.mul(1.32).sub(wz.mul(1.08)).add(tS.mul(2.55))).mul(-0.022))
      .add(cos(wx.mul(2.85).add(wz.mul(2.42)).sub(tS.mul(3.4))).mul(0.015))
      .add(sin(wx.mul(5.2).sub(wz.mul(4.1)).add(tS.mul(4.3))).mul(-0.010))
      .mul(rAmp);

    const dz = cos(wx.mul(0.11).add(wz.mul(0.08)).add(tS.mul(0.72)))
      .mul(0.038)
      .add(sin(wx.mul(0.27).sub(wz.mul(0.21)).sub(tS.mul(1.22))).mul(0.036))
      .add(cos(wx.mul(0.61).add(wz.mul(0.49)).add(tS.mul(1.85))).mul(0.026))
      .add(sin(wx.mul(1.32).sub(wz.mul(1.08)).add(tS.mul(2.55))).mul(0.020))
      .add(cos(wx.mul(2.85).add(wz.mul(2.42)).sub(tS.mul(3.4))).mul(0.014))
      .add(sin(wx.mul(5.2).sub(wz.mul(4.1)).add(tS.mul(4.3))).mul(0.009))
      .mul(rAmp);

    const waterN = normalize(vec3(dx.mul(-2.25), float(1.0), dz.mul(-2.25)));
    const viewDir = normalize(cameraPosition.sub(wp));
    const ndotv = clamp(dot(waterN, viewDir), 0.0, 1.0);
    const fresnel = pow(float(1.0).sub(ndotv), float(3.4));

    // Shoreline Fresnel darkening near the seawall (Z = 0) so the dark bay hugs the concrete edge naturally
    const shoreDarken = smoothstep(float(0.0), float(-36.0), wz).mul(0.42).add(0.58);

    // Base water albedo: deep glossy obsidian-navy so reflections stretch cleanly downward
    const baseWaterCol = mix(
      this.uWaterDeep.mul(0.54).add(vec3(0.003, 0.006, 0.016)),
      this.uWaterShallow.mul(0.62).add(vec3(0.008, 0.018, 0.042)),
      fresnel.mul(0.76),
    ).mul(shoreDarken);
    this.waterMaterial.colorNode = baseWaterCol;

    // Shimmering vertical reflections for skyline, bridges, concessionaire awnings & promenade lamps
    const skylineSpan = smoothstep(float(10.0), float(-220.0), wz).mul(
      float(1.0).sub(smoothstep(float(-1200.0), float(-3400.0), wz)),
    );
    const bridgeSpan = smoothstep(float(-95.0), float(-150.0), wz).mul(
      float(1.0).sub(smoothstep(float(-220.0), float(-320.0), wz)),
    );
    const nearPromenadeSpan = float(1.0).sub(smoothstep(float(-1.5), float(-74.0), wz));
    const waveChop = float(0.38).add(
      sin(wz.mul(0.92).add(this.uTime.mul(3.2)).add(waterN.z.mul(38.0))).mul(0.62),
    );

    const cityColsA = pow(max(float(0.0), sin(wx.mul(0.14).add(waterN.x.mul(16.0)))), float(5.5));
    const cityColsB = pow(max(float(0.0), sin(wx.mul(0.38).sub(waterN.x.mul(12.0)).add(1.3))), float(8.0));
    const cityColsC = pow(max(float(0.0), cos(wx.mul(0.23).add(waterN.x.mul(18.0)).sub(0.7))), float(11.0));
    const warmCityShimmer = vec3(1.0, 0.72, 0.36).mul(cityColsA.mul(0.14).add(0.009)).mul(skylineSpan).mul(waveChop);
    const coolCityShimmer = vec3(0.34, 0.64, 0.96).mul(cityColsB.mul(0.11).add(0.008)).mul(skylineSpan).mul(waveChop);
    const accentCityShimmer = vec3(0.62, 0.72, 0.88).mul(cityColsC.mul(0.036)).mul(skylineSpan).mul(waveChop);

    // Bridge arch / deck amber-white reflected ribbons across the harbor
    const bridgeCols = pow(max(float(0.0), sin(wx.mul(0.42).add(waterN.x.mul(15.0)))), float(9.0));
    const bridgeShimmer = vec3(1.0, 0.82, 0.52)
      .mul(bridgeCols.mul(0.14).add(0.014))
      .mul(bridgeSpan)
      .mul(waveChop);

    // Subtle warm harbor-flank flotilla boat shimmer streaks
    const flankMask = smoothstep(float(45.0), float(120.0), abs(wx)).mul(
      float(1.0).sub(smoothstep(float(600.0), float(1800.0), abs(wx))),
    );
    const flotillaCols = pow(max(float(0.0), sin(wx.mul(0.48).add(waterN.x.mul(10.0)).add(2.1))), float(12.0));
    const flotillaGlow = vec3(1.0, 0.78, 0.44)
      .mul(flotillaCols.mul(0.11))
      .mul(flankMask)
      .mul(smoothstep(float(-15.0), float(-95.0), wz))
      .mul(waveChop);

    // Concessionaire row & promenade warm 2900K vertical awning shimmer columns (X = ±26..±74)
    const stallZoneMask = smoothstep(float(18.0), float(24.0), abs(wx)).mul(
      float(1.0).sub(smoothstep(float(76.0), float(88.0), abs(wx))),
    );
    const awningCols = pow(max(float(0.0), cos(wx.mul(0.52).add(waterN.x.mul(12.0)))), float(7.5));
    const awningGlow = vec3(1.0, 0.68, 0.30)
      .mul(awningCols.mul(0.18).add(0.02))
      .mul(stallZoneMask)
      .mul(nearPromenadeSpan)
      .mul(waveChop);

    // Restrained golden promenade lamp reflection pools along the seawall edge
    const lampBands = pow(max(float(0.0), cos(wx.mul(0.31).add(waterN.x.mul(14.0)))), float(6.5));
    const promenadeGlow = vec3(1.0, 0.74, 0.36)
      .mul(lampBands.mul(0.15).add(0.022))
      .mul(nearPromenadeSpan)
      .mul(shoreDarken)
      .mul(waveChop);

    // Gentle moonlit horizon sheen + physically attenuated colored sky-bounce wash from big bursts
    const horizonSheen = this.uWaterGlow.mul(fresnel.mul(0.12).add(0.012));
    const skyBounceWash = this.uFlashColor
      .mul(this.uFlashIntensity)
      .mul(fresnel.mul(0.19).add(0.036))
      .mul(waveChop.mul(0.42).add(0.58));

    let waterEmissive = horizonSheen
      .add(skyBounceWash)
      .add(warmCityShimmer)
      .add(coolCityShimmer)
      .add(accentCityShimmer)
      .add(bridgeShimmer)
      .add(flotillaGlow)
      .add(awningGlow)
      .add(promenadeGlow);

    // 12 Dynamic Firework Burst Vertical Shimmer Ribbons directly beneath every aerial & water shell!
    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      const slot = this.burstSlots[i];
      const bPos = slot.pos;
      const bCol = slot.col;
      const bInt = slot.inten;

      const lVec = bPos.sub(wp);
      const lDist = max(float(0.001), length(lVec));
      const lDir = lVec.div(lDist);
      const hVec = normalize(lDir.add(viewDir));

      const spec = pow(max(dot(waterN, hVec), float(0.0)), float(72.0));
      const broad = pow(max(dot(waterN, hVec), float(0.0)), float(9.0));
      const atten = float(1.0).div(float(1.0).add(lDist.mul(lDist).mul(0.00014)));

      // Long shimmering viewer-aligned ribbon extending vertically down from each shell X/Z
      const camToBurst2D = vec2(bPos.x.sub(cameraPosition.x), bPos.z.sub(cameraPosition.z));
      const burstDist2D = max(float(0.001), length(camToBurst2D));
      const camToBurstDir = camToBurst2D.div(burstDist2D);

      const camToWater2D = vec2(wp.x.sub(cameraPosition.x), wp.z.sub(cameraPosition.z));
      const alongRay = dot(camToWater2D, camToBurstDir);
      const perpDist = abs(camToWater2D.x.mul(camToBurstDir.y).sub(camToWater2D.y.mul(camToBurstDir.x)));

      const inSpan = smoothstep(float(4.0), float(22.0), alongRay).mul(
        float(1.0).sub(smoothstep(burstDist2D.mul(0.84), burstDist2D.mul(1.52), alongRay)),
      );
      const streakWidth = float(2.8).add(alongRay.mul(0.042)).add(abs(waterN.x).mul(14.5));
      const streakMask = exp(perpDist.mul(perpDist).negate().div(max(float(1.0), streakWidth.mul(streakWidth)))).mul(
        inSpan,
      );
      const glitterBars = float(0.40).add(
        pow(max(float(0.0), sin(alongRay.mul(0.95).add(waterN.z.mul(44.0)).sub(this.uTime.mul(3.6)))), float(4.2)).mul(
          1.05,
        ),
      );

      // Controlled mirror pop for low-altitude Water Shells
      const lowBurstBoost = float(1.0).add(exp(max(float(0.0), bPos.y).mul(-0.048)).mul(0.75));

      const burstContrib = bCol
        .mul(bInt)
        .mul(lowBurstBoost)
        .mul(atten.mul(spec.mul(2.0).add(broad.mul(0.26))).add(streakMask.mul(glitterBars).mul(0.52)));

      waterEmissive = waterEmissive.add(burstContrib);
    }

    this.waterMaterial.emissiveNode = waterEmissive.mul(this.uReflectionQuality);

    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    this.waterMesh.position.set(0, 0, -600);
    this.group.add(this.waterMesh);
  }

  public setQualityPreset(quality: GraphicsQuality): void {
    const scale = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : quality === 'high' ? 1.0 : 1.12;
    this.uReflectionQuality.value = scale;
  }

  public applyVenuePalette(palette: VenuePalette, waterLevel: number): void {
    this.uZenith.value.set(palette.skyZenith);
    this.uHorizon.value.set(palette.skyHorizon);
    this.uGlow.value.set(palette.horizonGlow);

    this.uWaterDeep.value.set(palette.waterDeep);
    this.uWaterShallow.value.set(palette.waterShallow);
    this.uWaterGlow.value.set(palette.horizonGlow);
    this.waterMesh.position.y = waterLevel;
  }

  public applyWeatherAndNight(weather: WeatherPreset, nightDepth: number, windStrength: number): void {
    const hazeMult = weather === 'humid_haze' ? 1.52 : weather === 'light_wind' ? 0.92 : 1.0;
    this.uNightDepth.value = nightDepth;
    this.uHazeBoost.value = hazeMult;
    this.uWind.value = windStrength;
    this.uStarNightVis.value = nightDepth * (weather === 'humid_haze' ? 0.62 : 1.0);
  }

  public update(
    elapsedTime: number,
    lightPositions: THREE.Vector3[],
    lightColors: THREE.Color[],
    lightIntensities: number[],
  ): void {
    this.uTime.value = elapsedTime;

    let maxInt = 0;
    let strongestIdx = 0;

    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      this.burstSlots[i].pos.value.copy(lightPositions[i]);
      this.burstSlots[i].col.value.copy(lightColors[i]);
      this.burstSlots[i].inten.value = lightIntensities[i];
      if (lightIntensities[i] > maxInt) {
        maxInt = lightIntensities[i];
        strongestIdx = i;
      }
    }

    this.uFlashColor.value.copy(lightColors[strongestIdx]);
    this.uFlashIntensity.value = maxInt;
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.starPoints.geometry.dispose();
    this.starMaterial.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMaterial.dispose();
  }
}
