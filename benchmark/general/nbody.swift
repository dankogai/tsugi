// nbody: the Sun and the four outer planets, 1000000 steps of 0.01 days:
// float arithmetic and the fields of structs. The energy is printed before
// and after.
import Foundation

let pi = 3.141592653589793
let solarMass = 4 * pi * pi
let daysPerYear = 365.24
let steps = 1000000

struct Body {
  var x, y, z, vx, vy, vz, mass: Double

  init(
    _ x: Double, _ y: Double, _ z: Double,
    _ vx: Double, _ vy: Double, _ vz: Double, _ mass: Double
  ) {
    self.x = x
    self.y = y
    self.z = z
    self.vx = vx * daysPerYear
    self.vy = vy * daysPerYear
    self.vz = vz * daysPerYear
    self.mass = mass * solarMass
  }
}

var bodies = [
  Body(0, 0, 0, 0, 0, 0, 1),
  Body(
    4.84143144246472090e+00, -1.16032004402742839e+00,
    -1.03622044471123109e-01, 1.66007664274403694e-03,
    7.69901118419740425e-03, -6.90460016972063023e-05,
    9.54791938424326609e-04),
  Body(
    8.34336671824457987e+00, 4.12479856412430479e+00,
    -4.03523417114321381e-01, -2.76742510726862411e-03,
    4.99852801234917238e-03, 2.30417297573763929e-05,
    2.85885980666130812e-04),
  Body(
    1.28943695621391310e+01, -1.51111514016986312e+01,
    -2.23307578892655734e-01, 2.96460137564761618e-03,
    2.37847173959480950e-03, -2.96589568540237556e-05,
    4.36624404335156298e-05),
  Body(
    1.53796971148509165e+01, -2.59193146099879641e+01,
    1.79258772950371181e-01, 2.68067772490389322e-03,
    1.62824170038242295e-03, -9.51592254519715870e-05,
    5.15138902046611451e-05),
]

func offsetMomentum() {
  var px = 0.0, py = 0.0, pz = 0.0
  for b in bodies {
    px += b.vx * b.mass
    py += b.vy * b.mass
    pz += b.vz * b.mass
  }
  bodies[0].vx = -px / solarMass
  bodies[0].vy = -py / solarMass
  bodies[0].vz = -pz / solarMass
}

func energy() -> Double {
  var e = 0.0
  for i in 0..<bodies.count {
    let b = bodies[i]
    e += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
    for j in (i + 1)..<bodies.count {
      let c = bodies[j]
      let dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z
      e -= b.mass * c.mass / (dx * dx + dy * dy + dz * dz).squareRoot()
    }
  }
  return e
}

func advance(_ dt: Double) {
  let n = bodies.count
  for i in 0..<n {
    for j in (i + 1)..<n {
      let dx = bodies[i].x - bodies[j].x
      let dy = bodies[i].y - bodies[j].y
      let dz = bodies[i].z - bodies[j].z
      let d2 = dx * dx + dy * dy + dz * dz
      let mag = dt / (d2 * d2.squareRoot())
      let mi = bodies[i].mass, mj = bodies[j].mass
      bodies[i].vx -= dx * mj * mag
      bodies[i].vy -= dy * mj * mag
      bodies[i].vz -= dz * mj * mag
      bodies[j].vx += dx * mi * mag
      bodies[j].vy += dy * mi * mag
      bodies[j].vz += dz * mi * mag
    }
  }
  for i in 0..<n {
    bodies[i].x += dt * bodies[i].vx
    bodies[i].y += dt * bodies[i].vy
    bodies[i].z += dt * bodies[i].vz
  }
}

offsetMomentum()
print(String(format: "%.9f", energy()))
for _ in 0..<steps { advance(0.01) }
print(String(format: "%.9f", energy()))
