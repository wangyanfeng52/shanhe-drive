// Fictional production cars. Dimensions in m, top speed in km/h and 0–100 in s.
// grip/brakes are dry-road accelerations (m/s²). Response is a steering gain.
// 'powerKnee' sets where low-gear torque begins falling away with road speed.
function powertrain(top, zero, length, width, grip, brakes, response, gravel, powerKnee) {
  const vmax=top/3.6, f=(100/3.6)/vmax;
  // Integral of dt=dv/a(v) for a(v)=launch*{1-(v/vmax)²}/{1+v/powerKnee}.
  // Tying the display to the power curve keeps 0–100 targets reproducible.
  const launch=vmax*(Math.atanh(f)-.5*vmax/powerKnee*Math.log1p(-f*f))/zero;
  return Object.freeze({top,zero,length,width,grip,brakes,response,gravel,powerKnee,vmax,launch});
}

export const engines=Object.freeze({
  gt:     powertrain(278,3.8,4.74,1.96,12.2,12.1,1.00,.69,51),
  apex:   powertrain(338,2.7,4.64,2.06,14.1,13.3,1.15,.61,64),
  torino: powertrain(313,3.3,4.84,1.94,12.8,12.4, .96,.64,66),
  atlas:  powertrain(258,4.6,5.04,2.05, 9.6,10.6, .84,.88,39),
  regent: powertrain(265,5.1,5.38,1.94,10.2,11.0, .88,.72,47)
});
