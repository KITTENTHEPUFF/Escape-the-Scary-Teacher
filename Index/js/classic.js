"use strict";
/* ============================================================
   ORIGINAL CLASSIC CHASE GAMEPLAY (ported from Original pathfinding.html)
   Isolated from Survival, Boss Fight, 2v2, and Training modes.
   Tuff's visuals, menus, cosmetics, and all other modes are preserved.
============================================================ */
function originalClassicChaseActive() {
  return currentGameMode === "classic" && expansionMode !== "lab";
}

const originalClassicTeacherSpawns = [820, 500, 180, 930, 60];
function originalClassicTeacherSpawn(index) {
  const floor = platforms[0];
  if (!floor) return null;
  const width = 62, height = 60;
  const x = Math.max(floor.x, Math.min(floor.x + floor.w - width,
    originalClassicTeacherSpawns[Math.min(index, 4)] ?? 820));
  return { x, y: floor.y - height, platform: 0 };
}

function classicOriginalFindUpwardRoute(startIndex, goalIndex) {

  if (startIndex === goalIndex)
    return [startIndex];

  if (
    startIndex < 0 ||
    goalIndex < 0 ||
    startIndex >= platforms.length ||
    goalIndex >= platforms.length
  ) {
    return null;
  }

  const goalLevel = platforms[goalIndex].level;
  const previous = new Array(platforms.length).fill(-1);
  const visited = new Array(platforms.length).fill(false);
  const queue = [startIndex];

  visited[startIndex] = true;

  while (queue.length > 0) {

    const current = queue.shift();
    const currentLevel = platforms[current].level;
    const candidates = [];

    for (let i = 1; i < platforms.length; i++) {

      if (visited[i] || i === current)
        continue;

      const candidate = platforms[i];

      if (
        candidate.level <= currentLevel ||
        candidate.level > goalLevel
      ) {
        continue;
      }

      /*
       * ALL-MAP ELEVATION ROUTING:
       * When climbing, the teacher may only move to the NEXT elevation
       * level. It cannot skip an elevation even if a farther platform looks
       * physically reachable. Platforms that share an elevation remain part
       * of the same level, so this is platform-by-platform in elevation,
       * not an unnecessary tour through every side-by-side platform.
       *
       * Combined with the confirmed-landing rule, the route can advance
       * again only after the teacher actually lands on that next elevation.
       */
      if (candidate.level !== currentLevel + 1) {
        continue;
      }

      if (!reachableByJump(current, i))
        continue;

      candidates.push(i);
    }

    /*
     * Prefer large safe progress toward the player's level, then
     * platforms horizontally closer to the player's actual platform.
     * BFS still guarantees that every selected hop is reachable.
     */
    candidates.sort(function(a, b) {

      if (a === goalIndex) return -1;
      if (b === goalIndex) return 1;

      const levelDifference =
        platforms[b].level - platforms[a].level;

      if (levelDifference !== 0)
        return levelDifference;

      return (
        Math.abs(centerOf(platforms[a]) - centerOf(platforms[goalIndex])) -
        Math.abs(centerOf(platforms[b]) - centerOf(platforms[goalIndex]))
      );
    });

    for (const next of candidates) {

      visited[next] = true;
      previous[next] = current;

      if (next === goalIndex) {

        const route = [goalIndex];
        let step = goalIndex;

        while (step !== startIndex) {
          step = previous[step];

          if (step < 0)
            return null;

          route.push(step);
        }

        route.reverse();
        return route;
      }

      queue.push(next);
    }
  }

  return null;
}

/*
 * Classic Teacher #3 is a strict platform climber, not a floor interceptor.
 * If the complete path to the player's particular platform is temporarily
 * unavailable, continue toward the next reachable elevation rather than
 * reverting to Teacher #2's floor-only chase behavior.
 */
function classicTeacher3RecoveryClimb(currentIndex, studentIndex) {
  if (!teacher.strictNoShortcuts || teacher.floorOnlyInterceptor ||
      currentIndex < 0 || studentIndex < 0 ||
      currentIndex >= platforms.length || studentIndex >= platforms.length)
    return false;

  const currentLevel = platforms[currentIndex].level;
  const studentLevel = platforms[studentIndex].level;
  if (studentLevel <= currentLevel) return false;

  const studentCenter = centerOf(platforms[studentIndex]);
  let best = -1;
  let bestScore = Infinity;
  for (let i = 1; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.level !== currentLevel + 1 ||
        !reachableByJump(currentIndex, i)) continue;
    const score = Math.abs(centerOf(p) - studentCenter);
    if (score < bestScore) { bestScore = score; best = i; }
  }

  // A same-elevation platform can be used as a stepping stone when the
  // next level cannot be reached from the current one. Never skip levels.
  if (best < 0 && currentLevel > 0) {
    for (let i = 1; i < platforms.length; i++) {
      if (i === currentIndex || platforms[i].level !== currentLevel ||
          !reachableByJump(currentIndex, i)) continue;
      let onward = Infinity;
      for (let j = 1; j < platforms.length; j++) {
        if (platforms[j].level !== currentLevel + 1 ||
            !reachableByJump(i, j)) continue;
        onward = Math.min(onward,
          Math.abs(centerOf(platforms[j]) - studentCenter));
      }
      if (onward < bestScore) { bestScore = onward; best = i; }
    }
  }

  if (best < 0) return false;
  teacher.targetPlatform = best;
  teacher.targetFloorSection = -1;
  teacher.targetAction = "jump";
  return true;
}

function classicOriginalChooseReachableTarget() {

  /*
   * TEACHER #2: FLOOR-ONLY INTERCEPTOR
   * It never targets elevated platforms. It stays on the bottom floor and
   * races underneath the student's horizontal position.
   */
  if (teacher.floorOnlyInterceptor) {
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
    return;
  }

  /*
   * ROUTE PROGRESSION RULE:
   * teacher.platform means "last CONFIRMED platform landing", not merely
   * a platform the teacher is touching/passing. While airborne, never use
   * findPlatform() to advance the route.
   */
  const currentPlatform =
    teacher.platform >= 0 &&
    teacher.platform < platforms.length
      ? teacher.platform
      : (teacher.grounded ? findPlatform(teacher) : -1);

  if (currentPlatform < 0)
    return;

  if (teacher.grounded)
    teacher.platform = currentPlatform;

  const studentP = studentPlatform();

  if (
    studentP < 0 ||
    studentP >= platforms.length
  ) {
    return;
  }

  /*
   * SAME PLATFORM
   *
   * Chase the player directly. Never use a platform center as the
   * destination because the player may be standing at either end.
   */
  if (currentPlatform === studentP) {

    teacher.targetPlatform = currentPlatform;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "chase";
    return;

  }

  /*
   * FLOOR
   *
   * The floor is always a valid recovery route. Once the teacher is
   * on the floor, it can walk horizontally and jump back up.
   */
  if (studentP === 0) {

    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  const teacherLevel = platforms[currentPlatform].level;
  const studentLevel = platforms[studentP].level;
  if (survivalModeActive() && !teacher._arenaTravelRoute && studentLevel >= teacherLevel) {
    const hop=survivalReachableHop(currentPlatform,studentP);
    teacher.targetPlatform=hop>=0?hop:0;
    teacher.targetAction=hop>=0?"jump":"floor";
    teacher.targetFloorSection=-1;
    return;
  }


  /*
   * CHAOS FINAL PLATFORM OVERRIDE
   *
   * If the teacher is on the second-highest Chaos platform and the
   * player is on/bouncing from the top platform's jump pad, ALWAYS
   * commit to the final jump. Do not let the generic route finder
   * replace this with a floor/drop target.
   */
  if (
    isChaosFinalJump(currentPlatform, studentP)
  ) {

    teacher.targetPlatform = 10;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "jump";
    return;

  }

  /*
   * PLAYER IS ABOVE THE TEACHER
   *
   * Find a complete chain of physically reachable upward jumps and
   * commit to the next hop in that chain.  This avoids dead-end or
   * misleading choices on irregular maps such as CHAOS.
   */
  if (studentLevel > teacherLevel) {

    const upwardRoute =
      classicOriginalFindUpwardRoute(currentPlatform, studentP);

    if (
      upwardRoute &&
      upwardRoute.length >= 2
    ) {

      teacher.targetPlatform = upwardRoute[1];
      teacher.targetFloorSection = -1;
      teacher.targetAction = "jump";
      return;

    }

    // #3 must not turn into the floor-only interceptor just because the
    // complete route is blocked. Keep climbing one reachable level at a time.
    if (classicTeacher3RecoveryClimb(currentPlatform, studentP)) return;

    /*
     * If there is no upward chain from the current platform, return
     * to the floor and approach a better starting point.
     */
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  /*
   * PLAYER IS BELOW THE TEACHER
   *
   * THIS IS THE IMPORTANT FIX.
   *
   * Do NOT jump when going downward. A downward jump makes the
   * teacher rise above its current platform and then collide with
   * that same platform again while falling. That is exactly what
   * caused the teacher to become stuck on the upper platform.
   *
   * Instead, walk off the edge of the current platform and let
   * gravity carry the teacher down. If the lower platform overlaps
   * the current platform horizontally, it can be landed on directly.
   */
  if (studentLevel < teacherLevel) {

    const lowerCandidates = [];

    for (let i = 1; i < platforms.length; i++) {

      if (i === currentPlatform)
        continue;

      const p = platforms[i];

      if (p.level >= teacherLevel)
        continue;

      const horizontalOverlap =
        p.x < platforms[currentPlatform].x + platforms[currentPlatform].w &&
        p.x + p.w > platforms[currentPlatform].x;

      if (!horizontalOverlap)
        continue;

      lowerCandidates.push({
        index: i,
        score:
          Math.abs(p.level - studentLevel) * 1000 +
          Math.abs(centerOf(p) - centerOf(platforms[studentP]))
      });

    }

    if (lowerCandidates.length > 0) {

      lowerCandidates.sort(function(a, b) {
        return a.score - b.score;
      });

      teacher.targetPlatform = lowerCandidates[0].index;
      teacher.targetFloorSection = -1;
      teacher.targetAction = "drop";
      return;

    }

    /* No lower platform directly underneath: fall to the floor. */
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  /* Defensive fallback. */
  teacher.targetPlatform = 0;
  teacher.targetFloorSection = getStudentFloorSection();
  teacher.targetAction = "floor";

}

function classicOriginalChooseLowerTarget() {

  const current =
    teacher.platform;

  if (
    current < 0 ||
    current >= platforms.length
  ) {
    return;
  }

  if (studentPlatform() === 0) {

    teacher.targetPlatform = 0;

    teacher.targetFloorSection =
      getStudentFloorSection();

    return;
  }

  const currentLevel =
    platforms[current].level;

  const desiredLevel =
    platforms[
      studentPlatform()
    ].level;

  let best = -1;
  let bestScore = Infinity;

  for (let i = 1; i < platforms.length; i++) {

    if (i === current)
      continue;

    const p = platforms[i];

    if (p.level >= currentLevel)
      continue;

    /*
     * Never choose a lower platform unless the teacher can actually
     * land on it during a jump.
     */
    const jumpTime =
      getJumpTravelTime(
        current,
        i
      );

    if (jumpTime === Infinity)
      continue;

    const levelDifference =
      Math.abs(
        p.level -
        desiredLevel
      );

    const horizontalDifference =
      Math.abs(
        centerOf(p) -
        (student.x + student.w / 2)
      );

    const score =
      levelDifference * 500 +
      horizontalDifference +
      jumpTime * 100;

    if (score < bestScore) {

      bestScore = score;
      best = i;

    }
  }

  if (best >= 0) {

    teacher.targetPlatform =
      best;

    teacher.targetFloorSection = -1;

  } else {

    /*
     * Do not guess at a platform directly below. Stay on the current
     * platform until a genuinely reachable target exists.
     */
    teacher.targetPlatform =
      current;

    teacher.targetFloorSection = -1;

  }
}

function classicOriginalUpdateTeacher(dt) {
  /*
   * TEACHER #5 HARD FALL RECOVERY
   *
   * If #5 ever gets completely below the playfield, immediately put it
   * safely back on the bottom floor instead of allowing an endless fall.
   */
  if (
    (teacher.teacherNumber || 1) === 5 &&
    teacher.y > canvas.height + 80
  ) {
    const floor = platforms[0];

    teacher.x = Math.max(
      floor.x,
      Math.min(
        floor.x + floor.w - teacher.w,
        teacher.x
      )
    );

    teacher.y = floor.y - teacher.h;
    teacher.vx = 0;
    teacher.vy = 0;
    teacher.grounded = true;
    teacher.platform = 0;
    teacher.physicalPlatform = 0;

    teacher.middleHighPatrolTarget = -1;
    teacher.teacher5ChaseActive = false;
    teacher.committedJumpTarget = -1;
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "chase";
    teacher.decisionTimer = 0;
    teacher.movementStallTimer = 0;

    classicOriginalChooseReachableTarget();
    applyTeacher2And3Behavior(teacher);
  }


  /*
   * ENRAGED TEACHER CYCLE:
   * The teacher stays normal for the first 30 seconds.
   * Then it becomes enraged for 15 seconds, accelerating over
   * 4 seconds to slightly faster than the student's 300 px/s.
   * After that, the 30s calm / 15s enraged cycle repeats forever.
   */
  const cycleTime =
    gameTime % teacher.rageCycleDuration;

  const rageTime =
    cycleTime - teacher.rageStartTime;

  teacher.enraged =
    rageTime >= 0 &&
    rageTime < teacher.rageDuration;

  if (teacher.enraged) {

    const rageProgress =
      Math.max(
        0,
        Math.min(
          1,
          rageTime / teacher.rageRampDuration
        )
      );

    teacher.speed =
      (
        teacher.normalSpeed +
        (teacher.enragedSpeed - teacher.normalSpeed) *
        rageProgress
      ) *
      teacher.speedMultiplier;

  } else {

    teacher.speed =
      teacher.normalSpeed *
      teacher.speedMultiplier;

  }

  /* Keep the recorded platform tied to actual contact. */
  if (teacher.grounded) {

    const detectedPlatform = findPlatform(teacher);

    /*
     * Do not let Teacher #3's generic contact detection convert an accidental
     * shortcut landing into route progress while an exact hop is committed.
     */
    const preserveTeacher4RoutePlatform =
      teacher.strictNoShortcuts &&
      teacher.committedJumpTarget >= 0 &&
      detectedPlatform >= 0 &&
      detectedPlatform !== teacher.committedJumpTarget;

    if (detectedPlatform >= 0) {
      teacher.physicalPlatform = detectedPlatform;
    }

    if (
      detectedPlatform >= 0 &&
      !preserveTeacher4RoutePlatform
    ) {
      teacher.platform = detectedPlatform;
    }

  }

  /*
   * TEACHER #4 FORCE-DROP RECOVERY:
   * A strict jump lock is ONLY valid when its destination is above the
   * platform Teacher #3 is currently standing on.
   *
   * If the locked destination is below, cancel the jump lock completely and
   * immediately rebuild the route from the platform it is actually standing
   * on. This lets the normal lower-platform/floor logic walk Teacher #3 off
   * the correct edge and drop down instead of repeatedly trying to jump down.
   */
  if (
    teacher.strictNoShortcuts &&
    teacher.grounded &&
    teacher.committedJumpTarget >= 0 &&
    teacher.platform >= 0 &&
    teacher.platform < platforms.length &&
    teacher.committedJumpTarget < platforms.length &&
    platforms[teacher.committedJumpTarget].y > platforms[
      teacher.physicalPlatform >= 0 &&
      teacher.physicalPlatform < platforms.length
        ? teacher.physicalPlatform
        : teacher.platform
    ].y &&
    teacher.targetAction !== "strictDropToLocked"
  ) {
    teacher.committedJumpTarget = -1;
    teacher.targetPlatform = teacher.platform;
    teacher.targetAction = "chase";
    teacher.targetFloorSection = -1;
    teacher.decisionTimer = 0;

    // Recalculate NOW, on this same frame, from the real current platform.
    classicOriginalChooseReachableTarget();
  applyTeacher2And3Behavior(teacher);
  enforceTeacher4NextPlatform(teacher);

    // Safety: a downward destination must never leave #4 in jump mode.
    if (
      teacher.targetPlatform >= 0 &&
      teacher.targetPlatform < platforms.length &&
      platforms[teacher.targetPlatform].y > platforms[teacher.platform].y &&
      teacher.targetAction === "jump"
    ) {
      teacher.targetAction = "drop";
    }
  }

  /*
   * AIRBORNE TARGET LOCK:
   * Once a jump launches, keep its target fixed while the teacher is still
   * in the air. Teacher #3 keeps upward commitments strict, while downward
   * commitments are released above so normal drop routing can take over.
   */
  if (
    teacher.grounded &&
    teacher.committedJumpTarget < 0
  ) {
    classicOriginalChooseReachableTarget();
  applyTeacher2And3Behavior(teacher);
  enforceTeacher4NextPlatform(teacher);
  } else if (
    teacher.committedJumpTarget >= 0
  ) {
    teacher.targetPlatform = teacher.committedJumpTarget;
    teacher.targetFloorSection = -1;

    const committedIsBelow =
      teacher.platform >= 0 &&
      teacher.platform < platforms.length &&
      teacher.committedJumpTarget < platforms.length &&
      platforms[teacher.committedJumpTarget].y > platforms[teacher.platform].y;

    // Never command Teacher #3 to jump toward a platform below its feet.
    teacher.targetAction =
      teacher.strictNoShortcuts && committedIsBelow
        ? "drop"
        : "jump";
  }

  // Only Teacher #2 is permanently anchored to the floor in Classic.
  if (teacher.floorOnlyInterceptor) {
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
    teacher.platform = 0;
  }

  let targetCenter;

  /* Direct pursuit when sharing a platform. */
  if (
    teacher.platform >= 0 &&
    teacher.platform === studentPlatform()
  ) {

    targetCenter =
      student.x + student.w / 2;

  }

  /*
   * TEACHER #4 STRICT DOWNWARD RECOVERY
   *
   * If #4 accidentally lands farther along the route and the exact locked
   * platform is below, aim for a horizontal overlap with that locked platform.
   * Once overlapping it, walk off the accidental platform so gravity drops #4
   * onto the locked platform. The shortcut still never counts as route progress.
   */
  else if (
    teacher.strictNoShortcuts &&
    teacher.targetAction === "strictDropToLocked" &&
    teacher.committedJumpTarget >= 0 &&
    teacher.committedJumpTarget < platforms.length
  ) {
    const locked = platforms[teacher.committedJumpTarget];
    const physicalIndex =
      teacher.physicalPlatform >= 0 &&
      teacher.physicalPlatform < platforms.length
        ? teacher.physicalPlatform
        : findPlatform(teacher);

    const physical =
      physicalIndex >= 0 ? platforms[physicalIndex] : null;

    const lockedCenter = centerOf(locked);
    const teacherCenter = teacher.x + teacher.w / 2;

    if (physical) {
      /*
       * First move horizontally until the teacher overlaps the locked
       * platform below. Then continue toward the appropriate edge of the
       * physical platform so it actually falls instead of stopping above it.
       */
      const overlapsLockedHorizontally =
        teacher.x + teacher.w > locked.x + 4 &&
        teacher.x < locked.x + locked.w - 4;

      if (!overlapsLockedHorizontally) {
        targetCenter = lockedCenter;
      } else {
        const leftExit = physical.x - teacher.w / 2 - 8;
        const rightExit = physical.x + physical.w + teacher.w / 2 + 8;

        // Pick the exit that keeps the falling body closest to the locked platform.
        targetCenter =
          Math.abs(leftExit - lockedCenter) <= Math.abs(rightExit - lockedCenter)
            ? leftExit
            : rightExit;
      }
    } else {
      targetCenter = lockedCenter;
    }
  }

  /*
   * FLOOR ROUTE
   *
   * The player's actual X position is the destination. If the teacher
   * is still standing on an elevated platform, it must first walk OFF
   * that platform. If the player's X happens to be inside the current
   * platform, aiming directly at the player would make the teacher
   * stop on the platform forever. In that case, aim just beyond the
   * nearest edge instead so gravity can take over.
   */
  else if (
    teacher.targetAction === "floor"
  ) {

    const playerCenter =
      student.x + student.w / 2;

    if (
      teacher.platform > 0 &&
      teacher.grounded
    ) {

      const current =
        platforms[teacher.platform];

      const currentLeft =
        current.x;

      const currentRight =
        current.x + current.w;

      const teacherCenter =
        teacher.x + teacher.w / 2;

      if (
        playerCenter >= currentLeft &&
        playerCenter <= currentRight
      ) {

        /*
         * Player is horizontally above this platform.
         * Walk toward the closer edge, then leave the platform.
         */
        const distanceToLeft =
          Math.abs(teacherCenter - currentLeft);

        const distanceToRight =
          Math.abs(currentRight - teacherCenter);

        if (distanceToLeft <= distanceToRight) {

          targetCenter =
            currentLeft -
            teacher.w / 2 -
            5;

        } else {

          targetCenter =
            currentRight +
            teacher.w / 2 +
            5;

        }

      } else {

        /*
         * Player is outside the platform horizontally.
         * Walking directly toward the player naturally takes the
         * teacher off the platform.
         */
        targetCenter = playerCenter;

      }

    } else {

      /*
       * Already on the floor: pursue the player's actual position,
       * not the center of an arbitrary floor section.
       */
      targetCenter = playerCenter;

    }

  }

  /*
   * DOWNWARD ROUTE:
   * walk to an edge that will put the teacher over the lower target,
   * then let gravity do the descent. Never jump downward.
   */
  else if (
    teacher.targetAction === "drop" &&
    teacher.targetPlatform > 0
  ) {

    const current = platforms[teacher.platform];
    const lower = platforms[teacher.targetPlatform];

    const leftOverlap =
      Math.max(current.x, lower.x);
    const rightOverlap =
      Math.min(current.x + current.w, lower.x + lower.w);

    if (leftOverlap < rightOverlap) {

      /*
       * Move just beyond the nearest current-platform edge that still
       * leads into the lower platform's horizontal span.
       */
      const teacherHalf = teacher.w / 2;
      const currentCenter = centerOf(current);
      const overlapCenter =
        (leftOverlap + rightOverlap) / 2;

      if (overlapCenter < currentCenter) {
        targetCenter = current.x - teacherHalf - 3;
      } else {
        targetCenter = current.x + current.w + teacherHalf + 3;
      }

    } else {

      targetCenter = centerOf(lower);

    }

  }

  /*
   * UPWARD JUMP ROUTE:
   * while grounded, first walk to a reliable takeoff point on the
   * current platform. Once airborne, steer toward the target platform.
   */
  else if (
    teacher.targetPlatform > 0 &&
    teacher.targetAction === "jump"
  ) {

    if (
      teacher.grounded &&
      teacher.platform >= 0 &&
      teacher.platform < platforms.length
    ) {

      targetCenter =
        jumpTakeoffCenter(
          teacher.platform,
          teacher.targetPlatform
        );

    } else {

      targetCenter =
        centerOf(platforms[teacher.targetPlatform]);

    }

  }

  else {

    targetCenter =
      teacher.x + teacher.w / 2;

  }

  const teacherCenter =
    teacher.x + teacher.w / 2;

  const horizontalDifference =
    targetCenter - teacherCenter;

  /*
   * #4 ANTI-STALL WATCHDOG:
   * If #4 is grounded, has somewhere to go, but remains almost motionless,
   * force a fresh route calculation instead of allowing a stale state to
   * survive indefinitely.
   */
  /*
   * TEACHER #3 ANTI-STALL WATCHDOG
   *
   * If #3 is grounded, not touching the student, and effectively motionless
   * for too long, throw away the stale route and calculate a fresh strict
   * reachable move. This prevents one bad target from freezing #3 forever.
   */
  if (
    (teacher.teacherNumber || 1) === 3 &&
    teacher.grounded
  ) {
    const teacher3Center = teacher.x + teacher.w / 2;
    const student3Center = student.x + student.w / 2;
    const teacher3NotAtStudent =
      Math.abs(student3Center - teacher3Center) > 45;

    if (
      teacher3NotAtStudent &&
      Math.abs(teacher.vx) < 4
    ) {
      teacher.strictMovementStallTimer =
        (teacher.strictMovementStallTimer || 0) + dt;
    } else {
      teacher.strictMovementStallTimer = 0;
    }

    if (teacher.strictMovementStallTimer > 0.45) {
      teacher.committedJumpTarget = -1;
      teacher.targetPlatform = teacher.platform;
      teacher.targetFloorSection = -1;
      teacher.targetAction = "chase";
      teacher.decisionTimer = 0;
      teacher.strictMovementStallTimer = 0;

      classicOriginalChooseReachableTarget();
      applyTeacher2And3Behavior(teacher);
      enforceTeacher4NextPlatform(teacher);
    }
  }

  /*
   * TEACHER #4/#5 REAL MOVEMENT WATCHDOG
   *
   * Detect actual position change, not merely velocity/target state.
   * If either custom teacher remains grounded in essentially the same spot
   * for 0.55s, force a concrete physically reachable hop.
   */
  if (
    ((teacher.teacherNumber || 1) === 4 ||
     (teacher.teacherNumber || 1) === 5) &&
    teacher.grounded
  ) {
    const movedDistance =
      Math.hypot(
        teacher.x - (teacher.activeMovementLastX ?? teacher.x),
        teacher.y - (teacher.activeMovementLastY ?? teacher.y)
      );

    if (movedDistance < 2) {
      teacher.activeMovementStillTimer =
        (teacher.activeMovementStillTimer || 0) + dt;
    } else {
      teacher.activeMovementStillTimer = 0;
      teacher.activeMovementLastX = teacher.x;
      teacher.activeMovementLastY = teacher.y;
    }

    if (teacher.activeMovementStillTimer > 0.55) {
      const number = teacher.teacherNumber || 1;
      const currentIndex = teacher.platform;
      let forcedHop = -1;

      if (
        currentIndex >= 0 &&
        currentIndex < platforms.length
      ) {
        let highestLevel = 0;
        for (let i = 0; i < platforms.length; i++) {
          highestLevel = Math.max(highestLevel, platforms[i].level);
        }

        const objectiveX =
          student.x + student.w / 2;

        const goalLevel =
          number === 4
            ? highestLevel
            : Math.max(0, highestLevel - 3);

        forcedHop =
          findActiveTeacherHop(
            currentIndex,
            goalLevel,
            objectiveX,
            number === 4
          );
      }

      teacher.committedJumpTarget = -1;
      teacher.decisionTimer = 0;
      teacher.activeMovementStillTimer = 0;
      teacher.activeMovementLastX = teacher.x;
      teacher.activeMovementLastY = teacher.y;

      if (number === 5) {
        /*
         * #5's locked 4/5/6 state machine owns its rescue decision.
         * Do not inject an unrelated watchdog hop, because that was able
         * to fight the patrol and create 3rd/4th-highest oscillation.
         */
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        classicOriginalChooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      } else if (forcedHop >= 0) {
        teacher.targetPlatform = forcedHop;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
      } else {
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.targetAction = "floor";
      }
    }
  }

  if (
    ((teacher.teacherNumber || 1) === 4 ||
     (teacher.teacherNumber || 1) === 5) &&
    teacher.grounded
  ) {
    if (
      Math.abs(teacher.vx) < 4 &&
      Math.abs(horizontalDifference) <= 7 &&
      teacher.targetAction === "jump" &&
      teacher.jumpCooldown <= 0
    ) {
      teacher.movementStallTimer =
        (teacher.movementStallTimer || 0) + dt;
    } else {
      teacher.movementStallTimer = 0;
    }

    if (teacher.movementStallTimer > 0.35) {
      teacher.committedJumpTarget = -1;
      teacher.decisionTimer = 0;
      teacher.movementStallTimer = 0;

      if ((teacher.teacherNumber || 1) === 5) {
        /*
         * Preserve #5's patrol step/lock and let its own state machine
         * select the next legal 4/5/6 move.
         */
        classicOriginalChooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      } else {
        teacher.targetPlatform = teacher.platform;
        teacher.targetAction = "chase";
        teacher.targetFloorSection = -1;
        classicOriginalChooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      }
    }
  }

  /*
   * TEACHER #4 HARD UNSTUCK
   *
   * The normal route planner remains #4's main AI. But if #4 is grounded
   * and its real X/Y position has barely changed for 0.8 seconds, do not
   * keep recycling the same stale target. Pick a physically reachable
   * rescue target and launch immediately.
   *
   * This specifically fixes the Chaos case where #4 can sit forever on
   * a low platform even though an upward route exists.
   */
  if (
    (teacher.teacherNumber || 1) === 4 &&
    teacher.grounded
  ) {
    const actualMovement =
      Math.hypot(
        teacher.x - (teacher.activeMovementLastX ?? teacher.x),
        teacher.y - (teacher.activeMovementLastY ?? teacher.y)
      );

    if (actualMovement < 1.5) {
      teacher.teacher4HardStallTimer =
        (teacher.teacher4HardStallTimer || 0) + dt;
    } else {
      teacher.teacher4HardStallTimer = 0;
    }

    if (
      teacher.teacher4HardStallTimer > 0.8 &&
      teacher.jumpCooldown <= 0
    ) {
      const rescueTarget =
        findTeacher4RescueTarget(teacher);

      if (rescueTarget >= 0) {
        const rescueCenter =
          centerOf(platforms[rescueTarget]);
        const currentCenter =
          teacher.x + teacher.w / 2;
        const direction =
          Math.sign(rescueCenter - currentCenter) || 1;

        teacher.targetPlatform = rescueTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = rescueTarget;
        teacher.predictedStudentCenter = rescueCenter;

        /*
         * Launch NOW instead of waiting for the stale takeoff state that
         * caused the freeze. #4's 1000 jump and normal airborne steering
         * then carry it toward the chosen reachable platform.
         */
        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy = -teacher.jump;
        teacher.vx =
          direction *
          Math.min(
            teacher.speed,
            Math.max(180, teacher.speed * 0.72)
          );

        teacher.grounded = false;
        teacher.jumpCooldown = 0.7;
        teacher.teacher4HardStallTimer = 0;
        teacher.activeMovementStillTimer = 0;
        teacher.decisionTimer = 0;
      } else {
        /*
         * Absolute fallback: walk off the current platform and rebuild the
         * route from a lower landing rather than remaining frozen.
         */
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.targetAction = "floor";
        teacher.committedJumpTarget = -1;
        teacher.teacher4HardStallTimer = 0;
        teacher.decisionTimer = 0;
      }
    }
  }

  if (Math.abs(horizontalDifference) > 7) {

    teacher.vx +=
      Math.sign(horizontalDifference) *
      1000 *
      dt;

  } else {

    teacher.vx *= Math.pow(0.05, dt);

  }

  teacher.vx = Math.max(
    -teacher.speed,
    Math.min(teacher.speed, teacher.vx)
  );

  /*
   * Only upward routes use jumping. A lower target is reached by
   * walking off the platform, not by jumping and landing back on it.
   */
  if (
    teacher.grounded &&
    teacher.targetAction === "jump" &&
    teacher.targetPlatform > 0 &&
    teacher.jumpCooldown <= 0 &&
    (
      reachableByJump(teacher.platform, teacher.targetPlatform) ||
      isChaosFinalJump(teacher.platform, teacher.targetPlatform) ||
      (
        (
          (teacher.teacherNumber || 1) === 4 ||
          (teacher.teacherNumber || 1) === 5
        ) &&
        currentMapKey === "chaos" &&
        teacher.platform >= 0 &&
        teacher.platform < platforms.length &&
        platforms[teacher.platform].level === 0 &&
        teacher.targetPlatform >= 0 &&
        teacher.targetPlatform < platforms.length &&
        platforms[teacher.targetPlatform].level === 1
      )
    ) &&
    (
      survivalActive || currentMapKey !== "zigzag" ||
      platforms[teacher.targetPlatform].level ===
        platforms[teacher.platform].level + 1
    )
  ) {

    const launchCenter =
      jumpTakeoffCenter(
        teacher.platform,
        teacher.targetPlatform
      );

    const currentTeacherCenter =
      teacher.x + teacher.w / 2;

    /*
     * Do not jump until the teacher has actually moved into the
     * takeoff zone.  This is the key fix for the long upper CHAOS
     * routes.
     */
    const strictTeacherTargetIsBelow =
      teacher.strictNoShortcuts &&
      teacher.platform >= 0 &&
      teacher.targetPlatform >= 0 &&
      teacher.platform < platforms.length &&
      teacher.targetPlatform < platforms.length &&
      platforms[teacher.targetPlatform].y > platforms[teacher.platform].y;

    if (
      !teacher.floorOnlyInterceptor &&
      !strictTeacherTargetIsBelow &&
      Math.abs(currentTeacherCenter - launchCenter) <=
        (
          ((teacher.teacherNumber || 1) === 4 ||
           (teacher.teacherNumber || 1) === 5)
            ? 24
            : 14
        )
    ) {

      const chaosFinalJump =
        isChaosFinalJump(
          teacher.platform,
          teacher.targetPlatform
        );

      if (chaosFinalJump) {

        const targetCenter =
          centerOf(platforms[10]);

        const direction =
          Math.sign(
            targetCenter -
            currentTeacherCenter
          ) || 1;

        /*
         * This boost applies ONLY to Chaos platform 9 -> 10.
         * It does not change movement or jumps on the other maps.
         */
        teacher.vx =
          direction *
          Math.max(
            teacher.speed * 1.15,
            360
          );

        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy =
          -Math.max(
            teacher.jump,
            700
          );

      } else {

        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy = -teacher.jump;

      }

      // Lock this exact destination for the entire jump/recovery.
      /*
       * Final Teacher #3 launch guard: never commit a target more than one
       * elevation above the platform its body is physically standing on.
       */
      if (teacher.strictNoShortcuts) {
        enforceTeacher4NextPlatform(teacher);
      }

      teacher.committedJumpTarget = teacher.targetPlatform;
      teacher.grounded = false;
      teacher.jumpCooldown =
        (teacher.teacherNumber || 1) === 4 ? 0.7 : 0.7;

    }

  }

  teacher.jumpCooldown -= dt;

  if (teacher.jumpCooldown < 0)
    teacher.jumpCooldown = 0;

  teacher.vy += survivalGravity() * dt * ((teacher.deckGravityUntil||0)>gameplayNow()/1000 ? 2 : 1);

  const oldBottom = teacher.y + teacher.h;

  // Captured survival teachers cannot walk or sprint against the black hole.
  // Their position is controlled by the gravity orb's platform-safe pull.
  if ((teacher._floorGapRecoveryCooldown || 0) > 0) {
    teacher._floorGapRecoveryCooldown = Math.max(0, teacher._floorGapRecoveryCooldown - dt);
    // Briefly hold the landing while the pathfinder recalculates.
    teacher.vx = 0;
  }
  if(survivalModeActive() && (teacher.tidalRecoilTime||0)>0){
    teacher.vx=teacher.tidalRecoilVX||0;
    teacher.tidalRecoilVX*=Math.exp(-7*dt);
    teacher.tidalRecoilTime=Math.max(0,teacher.tidalRecoilTime-dt);
  }
  teacher.x += teacher.vx * dt;
  trySurvivalEdgeWrap(teacher, dt);

  /*
   * Keep Teacher #5 inside the horizontal playfield. This matters after
   * emergency floor recovery and prevents it from walking around the end
   * of the bottom floor.
   */
  if ((teacher.teacherNumber || 1) === 5) {
    if (teacher.x < 0) {
      teacher.x = 0;
      if (teacher.vx < 0) teacher.vx = 0;
    }

    if (teacher.x + teacher.w > canvas.width) {
      teacher.x = canvas.width - teacher.w;
      if (teacher.vx > 0) teacher.vx = 0;
    }
  }
  teacher.y += teacher.vy * dt;

  if (teacher.x < -20) {
    teacher.x = -20;
    teacher.vx = 0;
  }

  if (teacher.x + teacher.w > W + 20) {
    teacher.x = W + 20 - teacher.w;
    teacher.vx = 0;
  }

  teacher.grounded = false;

  /* Land on the highest platform crossed while falling. */
  if (teacher.vy >= 0) {

    let bestPlatform = -1;
    let bestY = Infinity;
    const newBottom = teacher.y + teacher.h;

    /*
     * EVERY platform is physically solid.
     *
     * The pathfinder may prefer one particular target platform, but it
     * must never disable collision with the other platforms. The old
     * "locked target" rule caused the teacher to fall straight through
     * perfectly valid platforms on every map.
     *
     * When several platform tops are crossed in a single frame, land on
     * the highest one first. This matches normal platform collision.
     */
    const teacher5StrictPatrolBand =
      getTeacher5StrictPatrolBand(teacher);

    for (let i = 0; i < platforms.length; i++) {
      if(teacher.polariousPhaseTime>0)continue;

      // Teacher #2 belongs permanently to the bottom floor.
      if (teacher.floorOnlyInterceptor && i !== 0)
        continue;

      /*
       * TEACHER #5 STRICT 4/5/6 LANDINGS:
       * Once the middle-high patrol has activated, outside platforms must
       * not intercept #5's jump/drop while the student is not close.
       */
      if (teacher5StrictPatrolBand) {
        const level = platforms[i].level;

        /*
         * TEACHER #5 FLOOR SAFETY:
         * The bottom floor is NEVER ghosted. Even while #5 has an exact
         * patrol destination locked, platform 0 must catch a missed jump.
         */
        const isSafetyFloor =
          i === 0 || level === 0;

        const insidePatrolBand =
          level === teacher5StrictPatrolBand.high ||
          level === teacher5StrictPatrolBand.mid ||
          level === teacher5StrictPatrolBand.low;

        if (!insidePatrolBand && !isSafetyFloor)
          continue;

        /*
         * Exact-target locking applies only to elevated patrol platforms.
         * The safety floor is always allowed to catch #5.
         */
        if (
          !isSafetyFloor &&
          teacher.middleHighPatrolTarget >= 0 &&
          teacher.middleHighPatrolTarget < platforms.length &&
          i !== teacher.middleHighPatrolTarget
        ) {
          continue;
        }
      }

      const p = platforms[i];

      const horizontalOverlap =
        teacher.x + teacher.w > p.x &&
        teacher.x < p.x + p.w;

      /*
       * A route step completes ONLY on a real top landing:
       * - the teacher must be falling/downward,
       * - its feet must cross the platform's top this frame,
       * - and its body must overlap the platform horizontally.
       *
       * Touching a side or the underside does NOT count as reaching it.
       */
      const crossedPlatformTop =
        teacher.vy >= 0 &&
        oldBottom <= p.y &&
        newBottom >= p.y;

      if (
        crossedPlatformTop &&
        horizontalOverlap
      ) {

        if (p.y < bestY) {
          bestY = p.y;
          bestPlatform = i;
        }

      }

    }

    if (bestPlatform >= 0) {

      const p = platforms[bestPlatform];

      teacher.y = p.y - teacher.h;
      teacher.vy = 0;
      teacher.grounded = true;

      /*
       * Teacher #3 may physically stand on an accidental platform, but its
       * route platform remains the last legitimate route platform until the
       * exact committed target is reached. Other teachers adopt every landing.
       */
      const teacher4AccidentalLanding =
        teacher.strictNoShortcuts &&
        teacher.committedJumpTarget >= 0 &&
        bestPlatform !== teacher.committedJumpTarget;

      // Always remember the platform the body is physically standing on.
      teacher.physicalPlatform = bestPlatform;

      if (!teacher4AccidentalLanding) {
        teacher.platform = bestPlatform;

        /*
         * Teacher #5 safety-floor recovery.
         */
        if (
          (teacher.teacherNumber || 1) === 5 &&
          bestPlatform === 0
        ) {
          teacher.middleHighPatrolTarget = -1;
          teacher.committedJumpTarget = -1;
          teacher.decisionTimer = 0;
        }
      }

      /*
       * SHORTCUT LANDINGS:
       * Teachers #1-#3 may accept any real platform they land on, allowing
       * stronger jump heights to create shortcuts.
       *
       * Teacher #3 is different: once it launches toward the next elevation,
       * an unintended landing does NOT become route progress. It remains
       * locked onto the intended platform until that exact platform is reached.
       */
      const strictWrongLanding =
        teacher.strictNoShortcuts &&
        teacher.committedJumpTarget >= 0 &&
        teacher.committedJumpTarget < platforms.length &&
        bestPlatform !== teacher.committedJumpTarget;

      if (strictWrongLanding) {
        /*
         * TRUE NO-SHORTCUT RULE FOR TEACHER #4:
         * The accidental platform is physically solid, so #4 may stand on it,
         * but it NEVER becomes route progress. Keep the exact originally
         * selected next-elevation platform locked.
         *
         * From this accidental landing, #4 will move/jump/drop as needed to
         * reach that exact locked platform. Only that platform clears the lock.
         */
        teacher.targetPlatform = teacher.committedJumpTarget;
        teacher.targetFloorSection = -1;
        teacher.decisionTimer = 0;

        const lockedY = platforms[teacher.committedJumpTarget].y;
        const landedY = platforms[bestPlatform].y;

        if (lockedY < landedY) {
          teacher.targetAction = "jump";
        } else if (lockedY > landedY) {
          /*
           * #4 landed farther ahead/higher in the route while its locked
           * platform is below. Keep the locked platform as the destination,
           * but use the accidental platform as the PHYSICAL launch/drop point.
           */
          teacher.targetAction = "strictDropToLocked";
        } else {
          // Same elevation but wrong platform: keep pursuing it horizontally.
          teacher.targetAction = "jump";
        }
      } else {
        // Exact committed platform reached, or a normal non-strict landing.
        teacher.committedJumpTarget = -1;
        teacher.targetPlatform = bestPlatform;
        teacher.targetAction = "chase";
        teacher.targetFloorSection = -1;
        teacher.decisionTimer = 0;
      }

    }

  }

  /* Recover teachers from floor gaps before they can fall off-screen.
   * The nearest real floor segment is used rather than blindly placing the
   * teacher over platforms[0], which may not cover the teacher's x position.
   * This also handles maps with separated bottom platforms. */
  if (teacher.vy >= 0 && !teacher.grounded &&
      !(teacher.polariousPhaseTime > 0)) {
    const floorPieces = platforms.map((p, i) => ({p, i})).filter(({p}) =>
      p.level === 0 || p.y >= H - 85);
    if (floorPieces.length) {
      const floorTop = Math.max(...floorPieces.map(({p}) => p.y));
      if (teacher.y + teacher.h > floorTop + 45) {
        const cx = teacher.x + teacher.w / 2;
        const nearest = floorPieces.reduce((best, item) => {
          const minX = item.p.x + teacher.w / 2;
          const maxX = item.p.x + item.p.w - teacher.w / 2;
          if (maxX < minX) return best;
          const landingX = Math.max(minX, Math.min(maxX, cx));
          const dist = Math.abs(landingX - cx);
          return !best || dist < best.dist ? {...item, landingX, dist} : best;
        }, null);
        if (nearest) {
          teacher.x = nearest.landingX - teacher.w / 2;
          teacher.y = nearest.p.y - teacher.h;
          teacher.vx = 0;
          teacher.vy = 0;
          teacher.grounded = true;
          teacher.platform = nearest.i;
          teacher.physicalPlatform = nearest.i;
          teacher.targetPlatform = nearest.i;
          teacher.committedJumpTarget = -1;
          teacher.targetAction = 'chase';
          teacher.decisionTimer = 0;
          teacher._arenaTravelRoute = null;
          teacher._floorGapRecoveryCooldown = 0.5;
        }
      }
    }
  }

  /* Safety reset if the teacher somehow falls below the map. */
  if (teacher.y > H + 150) {

    teacher.x = Math.max(
      0,
      Math.min(W - teacher.w, student.x + 150)
    );

    teacher.y = platforms[0].y - teacher.h;
    teacher.vx = 0;
    teacher.vy = 0;
    teacher.grounded = true;
    teacher.platform = 0;
    teacher.physicalPlatform = 0;
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;

  }

}

let teacher = {

  x: 820,
  y: 555,

  w: 62,
  h: 60,

  vx: 0,
  vy: 0,

  /*
   * Teacher #1 uses its original regular speed.
   * Teachers #2-#5 remain 25% slower.
   */
  speed: 320,

  normalSpeed: 320,
  enragedSpeed: 480,
  speedMultiplier: getDifficultySpeedMultiplier(),
  rageStartTime: 30,
  rageDuration: 15,
  rageCycleDuration: 45,
  rageRampDuration: 4,
  enraged: false,

  jump: 750,

  grounded: false,

  platform: 0,

  targetPlatform: 0,

  targetFloorSection: -1,

  targetAction: "floor",

  // Once a jump launches, keep the target fixed only until the teacher
  // lands on any real platform. This preserves intentional jump shortcuts.
  committedJumpTarget: -1,

  strictNoShortcuts: false,
  floorOnlyInterceptor: false,
  physicalPlatform: 0,
  predictedStudentCenter: null,

  decisionTimer: 0,

  jumpCooldown: 0,

  dropCooldown: 0,

  // Survival class fields; Classic always leaves all of these disabled.
  runner: false,
  chipper: false,
  tank: false,
  scout: false,
  hunter: false,
  teleporter: false,
  commander: false,
  commanderAttackCooldown: 0,
  hunterShootCooldown: 0,
  scoutDodgeUntil: 0,
  teleporterState: "retreat",
  teleporterCooldown: 0,
  teleporterWarningTimer: 0,
  teleporterWarningType: "",
  teleporterGotClose: false,
  teleporterFarPlatform: -1,
  runnerState: "normal",
  runnerEscapeTimer: 0,
  runnerRestTimer: 0,
  runnerTopPlatform: -1,

  color: "#ff477e",
  teacherNumber: 1

};

clearTeacherClassTraits(teacher);


/* ============================================================
   MULTIPLE TEACHERS
============================================================ */

/*
 * Teacher #1 exists from the beginning.
 * Classic Chase: one new teacher every 60 seconds:
 * #2 at 60 seconds, #3 at 120 seconds, #4 at 180 seconds,
 * and #5 at 240 seconds.
 * The game never creates more than five.
 *
 * Classic restores Original pathfinding.html's unique teacher roles,
 * fixed jump powers, and original teacher movement/path selection.
 * All other game modes retain their existing teacher behavior.
 *
 * The existing teacher AI uses the variable "teacher". During each
 * update/draw pass that variable is pointed at the teacher being processed.
 */
const teachers = [teacher];

/*
 * Teachers can now spawn all around the current map instead of only on
 * five floor positions. Each usable platform contributes three possible
 * spawn spots (left / center / right), so maps with more platforms also
 * naturally have more spawn locations.
 */
const TEACHER_ARCHETYPE_COUNT = 5;

function getTeacherSpawnPositions() {
  return cachedTeacherSpawnPositions;
}

const ENEMY_SPAWN_SAFE_RADIUS = 300;

function getTeacherSpawnPosition(index) {
  if (originalClassicChaseActive()) return originalClassicTeacherSpawn(index);
  const spots = cachedTeacherSpawnPositions;

  const playerCenterX = student.x + student.w / 2;
  const playerCenterY = student.y + student.h / 2;
  const safeRadiusSq =
    ENEMY_SPAWN_SAFE_RADIUS * ENEMY_SPAWN_SAFE_RADIUS;

  /*
   * First pass counts safe positions without allocating a filtered array.
   * Squared distance gives the exact same radius test without a square root.
   */
  let safeCount = 0;

  for (let i = 0; i < spots.length; i++) {
    const spawn = spots[i];
    const dx = spawn.x + 31 - playerCenterX;
    const dy = spawn.y + 30 - playerCenterY;

    if (dx * dx + dy * dy >= safeRadiusSq) {
      safeCount++;
    }
  }

  if (safeCount === 0) return null;

  const slot =
    ((index * 7 + Math.floor(index / 3) * 5) % safeCount +
      safeCount) %
    safeCount;

  /*
   * Second pass selects the same slot the old filtered array would have
   * produced, while creating no temporary array.
   */
  let safeIndex = 0;

  for (let i = 0; i < spots.length; i++) {
    const spawn = spots[i];
    const dx = spawn.x + 31 - playerCenterX;
    const dy = spawn.y + 30 - playerCenterY;

    if (dx * dx + dy * dy < safeRadiusSq) continue;

    if (safeIndex === slot) {
      return spawn;
    }

    safeIndex++;
  }

  return null;
}

/* ============================================================
   NEXT TEACHER SPAWN WARNING
   Shows an animated marker exactly 3 seconds before teacher #2
   through teacher #5 enter the game.
============================================================ */
const TEACHER_SPAWN_WARNING = 3;
const CLASSIC_TEACHER_SPAWN_INTERVAL = 60;

let instantFiveTeachersMode = false;

function getTeacherSpawnWarning() {

  if (survivalModeActive()) {
    const teacherCap = getSurvivalTeacherCap();

    if (
      teachers.length >= teacherCap ||
      gameTime >= survivalNextSpawnAt
    ) {
      return null;
    }

    const remaining = survivalNextSpawnAt - gameTime;
    if (remaining > 0 && remaining <= TEACHER_SPAWN_WARNING) {
      const archetypeIndex =
        survivalTeacherSerial % TEACHER_ARCHETYPE_COUNT;

      return {
        index: archetypeIndex,
        displayNumber: survivalTeacherSerial + 1,
        spawn: getTeacherSpawnPosition(survivalTeacherSerial),
        remaining: remaining,
        waveSize: Math.min(
          getSurvivalSpawnWaveSize(),
          teacherCap - teachers.length
        )
      };
    }

    return null;
  }

  if (teachers.length >= 5) return null;

  const nextIndex = teachers.length;
  const spawnAt = nextIndex * CLASSIC_TEACHER_SPAWN_INTERVAL;
  const remaining = spawnAt - gameTime;

  if (remaining > 0 && remaining <= TEACHER_SPAWN_WARNING) {
    return {
      index: nextIndex,
      displayNumber: nextIndex + 1,
      spawn: getTeacherSpawnPosition(nextIndex),
      remaining: remaining
    };
  }

  return null;
}

function drawTeacherSpawnAnimation() {

  const warning = getTeacherSpawnWarning();
  if (!warning || !warning.spawn) return;

  const x = warning.spawn.x;
  const y = warning.spawn.y;
  const cx = x + 31;
  const progress = 1 - warning.remaining / TEACHER_SPAWN_WARNING;
  const pulse = 0.5 + 0.5 * Math.sin(gameplayNow() / 90);
  const scale = 0.85 + progress * 0.15 + pulse * 0.08;

  ctx.save();
  ctx.translate(cx, y + 30);

  /* Glowing spawn zone */
  ctx.globalAlpha = 0.12 + pulse * 0.08;
  ctx.fillStyle = '#ff477e';
  ctx.fillRect(-48, -30, 96, 90);

  /* Expanding rings show exactly where the teacher will appear. */
  for (let r = 0; r < 3; r++) {
    const ring = ((progress * 70 + r * 25) % 75);
    ctx.globalAlpha = Math.max(0, 0.55 - ring / 150);
    ctx.strokeStyle = '#ff477e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 30, 28 + ring, 7 + ring * 0.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* Animated ghost of the teacher. */
  ctx.save();
  ctx.globalAlpha = 0.22 + pulse * 0.14;
  ctx.scale(scale, scale);
  ctx.translate(-31, -30);

  ctx.fillStyle = '#ff477e';
  ctx.fillRect(8, 28, 45, 27);
  ctx.fillRect(12, 4, 38, 28);
  ctx.fillRect(7, 0, 48, 13);
  ctx.fillRect(3, 8, 12, 32);
  ctx.fillRect(47, 8, 12, 32);
  ctx.fillRect(0, 30, 10, 23);
  ctx.fillRect(52, 30, 10, 23);
  ctx.restore();

  /* Downward arrows point at the spawn spot. */
  ctx.globalAlpha = 0.65 + pulse * 0.3;
  ctx.strokeStyle = '#ff477e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-38, -70);
  ctx.lineTo(-38, -48);
  ctx.moveTo(-46, -56);
  ctx.lineTo(-38, -48);
  ctx.lineTo(-30, -56);
  ctx.moveTo(38, -70);
  ctx.lineTo(38, -48);
  ctx.moveTo(30, -56);
  ctx.lineTo(38, -48);
  ctx.lineTo(46, -56);
  ctx.stroke();

  ctx.restore();

  /* Countdown stays above the animation. */
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (8);
  ctx.fillStyle = '#ff477e';
  ctx.globalAlpha = 0.8 + pulse * 0.2;
  ctx.font = 'bold 21px "Courier New", monospace';
  ctx.fillText('TEACHER #' + (warning.displayNumber || (warning.index + 1)) + ' INCOMING', cx, 430);
  ctx.font = 'bold 32px "Courier New", monospace';
  ctx.fillText(formatGameStat(warning.remaining) + 's', cx, 466);
  ctx.restore();
}

/*
 * COMMANDER SPAWN:
 * The Commander appears exactly halfway through each wave's kill target:
 * (50 × wave number) / 2 = 25 × wave number kills.
 *
 * It always enters on the usable platform whose center is furthest from
 * the student's center at the instant it spawns.
 */
function getCommanderSpawnPosition() {
  const playerCenterX = student.x + student.w / 2;
  const playerCenterY = student.y + student.h / 2;

  let bestPlatform = -1;
  let bestDistanceSq = -1;
  let bestSpawnX = 0;
  let bestSpawnY = 0;

  for (let platformIndex = 0; platformIndex < platforms.length; platformIndex++) {
    const p = platforms[platformIndex];
    if (!p || p.w < 90) continue;

    const spawnX = p._centerX - 31;
    const spawnY = p.y - 60;
    const dx = p._centerX - playerCenterX;
    const dy = spawnY + 30 - playerCenterY;
    const distanceSq = dx * dx + dy * dy;

    if (distanceSq > bestDistanceSq) {
      bestDistanceSq = distanceSq;
      bestPlatform = platformIndex;
      bestSpawnX = Math.max(
        p.x + 4,
        Math.min(p._right - 62 - 4, spawnX)
      );
      bestSpawnY = spawnY;
    }
  }

  if (bestPlatform < 0) return null;

  return {
    x: bestSpawnX,
    y: bestSpawnY,
    platform: bestPlatform
  };
}

function configureCommanderTeacher(target) {
  if (!target) return;

  /* Commander is its own exclusive Survival role. */
  clearTeacherClassTraits(target);
  target.runner = false;
  target.chipper = false;
  target.tank = false;
  target.scout = false;
  target.hunter = false;
  target.teleporter = false;
  target.commander = true;

  /*
   * COMMANDER STATS:
   * - 1000 HP
   * - 60 px/s base movement after its 0.25x Survival speed modifier,
   *   which is half a comparable Tank's 120 px/s
   * - 668.6 jump power, matching the minimum for all teachers
   * - 3x contact damage
   * - 50% stronger horizontal knockback than a Tank
   * - may land a contact attack only once every 4 seconds
   */
  target.normalSpeed = 240;
  target.speed = 60;
  target.enragedSpeed = 360;
  target.jump = 668.6;
  target.maxHp = 1000;
  target.hp = 1000;
  target.commanderAttackCooldown = 0;

  target.hunterShootCooldown = 0;
  target.scoutDodgeUntil = 0;
  target.teleporterState = "retreat";
  target.teleporterCooldown = 0;
  target.teleporterWarningTimer = 0;
  target.teleporterWarningType = "";
  target.teleporterGotClose = false;
  target.runnerState = "normal";
  target.runnerEscapeTimer = 0;
  target.runnerRestTimer = 0;
  target.runnerTopPlatform = -1;
}

function createCommanderTeacher(index) {
  const spawn = getCommanderSpawnPosition();
  if (!spawn) return false;

  return createAdditionalTeacher(index, {
    spawn: spawn,
    commander: true
  });
}

function createAdditionalTeacher(index, options=null) {
  const originalClassic = originalClassicChaseActive();

  const archetypeIndex =
    ((index % TEACHER_ARCHETYPE_COUNT) + TEACHER_ARCHETYPE_COUNT) %
    TEACHER_ARCHETYPE_COUNT;

  const spawn =
    options && options.spawn
      ? options.spawn
      : getTeacherSpawnPosition(index);

  /*
   * Normal enemies keep the 300px spawn-safety rule. The Commander uses
   * getCommanderSpawnPosition(), which deliberately selects the furthest
   * platform from the student.
   */
  if (!spawn) return false;

  const newTeacher = {
    x: spawn.x,
    y: spawn.y,

    w: 62,
    h: 60,

    vx: 0,
    vy: 0,

    /*
     * Teacher #4 keeps its existing shortcut-hunter speed.
     * Teacher #5 is faster now: 350 normal / 525 enraged.
     * Teachers #2 and #3 remain 240 normal / 360 enraged.
     */
    speed:
      archetypeIndex === 3 ? 264 :
      archetypeIndex === 4 ? 350 :
      240,

    normalSpeed:
      archetypeIndex === 3 ? 264 :
      archetypeIndex === 4 ? 350 :
      240,

    enragedSpeed:
      archetypeIndex === 3 ? 396 :
      archetypeIndex === 4 ? 525 :
      360,
    speedMultiplier: getDifficultySpeedMultiplier(),
    rageStartTime: 30,
    rageDuration: 15,
    rageCycleDuration: 45,
    rageRampDuration: 4,
    enraged: false,

    /*
     * Every teacher uses the same pathfinder, but receives its own random
     * jump power when it spawns.
     */
    jump: originalClassic
      ? (archetypeIndex === 1 ? 750 : archetypeIndex === 2 ? 676
          : archetypeIndex === 3 ? 1000 : archetypeIndex === 4 ? 700 : 750)
      : randomTeacherJumpPower(),

    grounded: true,

    platform: spawn.platform,

    targetPlatform: spawn.platform,
    targetFloorSection: -1,
    targetAction: "floor",
    committedJumpTarget: -1,

    // Restore original per-teacher Classic roles; other modes keep the shared AI.
    strictNoShortcuts: originalClassic && archetypeIndex === 2,
    floorOnlyInterceptor: originalClassic && archetypeIndex === 1,
    physicalPlatform: spawn.platform,
    predictedStudentCenter: null,

    // Survival class fields; Classic always leaves all of these disabled.
    runner: false,
    chipper: false,
    tank: false,
    scout: false,
    hunter: false,
    teleporter: false,
    commander: false,
    commanderAttackCooldown: 0,
    hunterShootCooldown: 0,
    teleporterState: "retreat",
    teleporterCooldown: 0,
    teleporterWarningTimer: 0,
    teleporterWarningType: "",
    teleporterGotClose: false,
    teleporterFarPlatform: -1,
    runnerState: "normal",
    runnerEscapeTimer: 0,
    runnerRestTimer: 0,
    runnerTopPlatform: -1,

    decisionTimer: 0,
    jumpCooldown: 0,
    dropCooldown: 0,

    color: "#ff477e",
    // Classic AI needs the real teacher number for the original distinct roles.
    // Survival retains the previous shared AI identity.
    teacherNumber: originalClassic ? archetypeIndex + 1 : 1,
    displayTeacherNumber: index + 1,
    hp: SURVIVAL_TEACHER_HEALTH,
    maxHp: SURVIVAL_TEACHER_HEALTH,
    topThreePatrol: originalClassic && archetypeIndex === 3,
    topThreePatrolActive: false,
    topThreePatrolDirection: -1,
    middleHighPatrol: originalClassic && archetypeIndex === 4,
    middleHighPatrolActive: false,
    middleHighPatrolDirection: -1,
    middleHighPatrolStep: 0,
    middleHighPatrolTarget: -1,
    teacher5ChaseActive: false,
    movementStallTimer: 0,
    strictMovementStallTimer: 0,
    activeMovementLastX: spawn.x,
    activeMovementLastY: spawn.y,
    activeMovementStillTimer: 0,
    teacher4HardStallTimer: 0
  };

  if (survivalModeActive()) {
    if (options && options.commander) {
      configureCommanderTeacher(newTeacher);
    } else {
      rollTeacherClassTraits(newTeacher);
    }
  } else {
    clearTeacherClassTraits(newTeacher);
  }

  // The assigned target stays with the teacher even as other teachers die.
  // Keep the living groups balanced; with an odd count the split differs by 1.
  if (coopActive()) {
    let p1Count = 0, p2Count = 0;
    for (const existing of teachers) {
      if (existing.coopTargetPlayer === 2) p2Count++;
      else p1Count++;
    }
    newTeacher.coopTargetPlayer = p1Count <= p2Count ? 1 : 2;
  }
  teachers.push(newTeacher);
  return true;
}


function spawnAllFiveTeachersNow() {
  instantFiveTeachersMode = true;

  while (teachers.length < 5) {
    if (!createAdditionalTeacher(teachers.length)) break;
  }

  message.textContent = "CHEAT: ALL 5 TEACHERS SPAWNED!";
}

function getSurvivalSpawnWaveSize() {
  /*
   * Wave difficulty still increases by spawning one more teacher at a time
   * for every new wave: Wave 1 = 1, Wave 2 = 2, Wave 3 = 3, etc.
   */
  if (survivalMaxWaveCheatEnabled) return coopActive() ? 10 : 5;
  return Math.max(1, survivalWaveNumber) * (coopActive() ? 2 : 1)*(survivalModifier("doubleTrouble")?2:1);
}

function getSurvivalWaveKillTarget() {
  /*
   * KILL TARGET FORMULA:
   * target = 50 × current wave number.
   *
   * These are kills earned DURING the current wave:
   * Wave 1 = 50 kills, Wave 2 = 100 kills, Wave 3 = 150 kills, etc.
   */
  return 50 * survivalWaveNumber;
}

function getSurvivalWaveKills() {
  return Math.max(0, survivalKills - survivalWaveStartKills);
}

function getSurvivalCommanderSpawnKillCount() {
  /*
   * Exactly half of the normal wave target:
   * (50 × wave number) / 2 = 25 × wave number.
   */
  return getSurvivalWaveKillTarget() / 2;
}

function startNextSurvivalWave() {
  survivalWaveNumber++;
  if(typeof extrasWaveCompleted === "function")extrasWaveCompleted();
  survivalWaveStartTime = gameTime;
  survivalWaveStartKills = survivalKills;
  survivalWaveClearing = false;
  survivalWaveCountdownStart = -1;
  survivalCommanderSpawnedThisWave = false;

  /*
   * The huge 3-2-1 countdown already gives the player a break, so the
   * next wave begins spawning almost immediately afterward.
   */
  survivalNextSpawnAt = gameTime + 0.25;

  survivalWaveNotice =
    "WAVE " + survivalWaveNumber +
    " — " + getSurvivalSpawnWaveSize() +
    " TEACHERS AT A TIME";
  survivalWaveNoticeTimer = 3.0;

  playSynthSound("zap", 0.30);
  expansionSoundCue("wave");
}

// Cooperative survival: divide living teachers as evenly as possible
// between P1 and P2. Assignments are stable unless deaths make the
// groups uneven. A downed player's pursuers temporarily chase the survivor.
function balanceCoopTeacherTargets() {
  if (!coopActive() || bossModeActive()) return;
  const p1=[],p2=[];
  for(const t of teachers) {
    if(t.coopTargetPlayer===2)p2.push(t);
    else {t.coopTargetPlayer=1;p1.push(t);}
  }
  while(p1.length>p2.length+1) {
    const moved=p1.pop();
    moved.coopTargetPlayer=2;
    moved.decisionTimer=0;
    p2.push(moved);
  }
  while(p2.length>p1.length+1) {
    const moved=p2.pop();
    moved.coopTargetPlayer=1;
    moved.decisionTimer=0;
    p1.push(moved);
  }
}
function getCoopTeacherTarget(t) {
  if(!coopActive())return student;
  if(p1RespawnTimer>0 && playerTwo.respawnTimer<=0)return playerTwo;
  if(playerTwo.respawnTimer>0 && p1RespawnTimer<=0)return student;
  return t.coopTargetPlayer===2 ? playerTwo : student;
}

function updateTeacherSpawnCount() {
  if (duelActive() || bossModeActive()) return;

  if (expansionMode === "target" || expansionMode === "lab" || expansionMode === "trial") return;
  if (survivalModeActive()) {
    /*
     * COMMANDER MIDPOINT SPAWN:
     * Spawn exactly one Commander as soon as this wave reaches
     * (50 × wave number) / 2 kills. This special spawn is not part of the
     * random role distribution and is allowed even if the normal active
     * teacher cap is currently full.
     */
    if (
      !survivalWaveClearing &&
      !survivalCommanderSpawnedThisWave &&
      getSurvivalWaveKills() >= getSurvivalCommanderSpawnKillCount()
    ) {
      if (createCommanderTeacher(survivalTeacherSerial)) {
        survivalTeacherSerial++;
        survivalCommanderSpawnedThisWave = true;
        survivalChestNotice =
          "COMMANDER INCOMING — " +
          Math.round(getSurvivalCommanderSpawnKillCount()) +
          " WAVE KILLS!";
        survivalChestNoticeTimer = 3.0;
        playSynthSound("zap", 0.34);
        expansionSoundCue("commander");
      }
    }

    /*
     * A wave stops creating new teachers once the player reaches that
     * wave's kill target. The player must then clear every teacher still
     * alive before the giant 3 -> 2 -> 1 countdown begins.
     */
    if (
      !survivalWaveClearing &&
      getSurvivalWaveKills() >= getSurvivalWaveKillTarget()
    ) {
      survivalWaveClearing = true;
      survivalWaveCountdownStart = -1;
      survivalChestNotice =
        "WAVE " + survivalWaveNumber +
        " TARGET REACHED — CLEAR THE TEACHERS";
      survivalChestNoticeTimer = 2.6;
    }

    if (survivalWaveClearing) {
      if (teachers.length === 0) {
        if (survivalWaveCountdownStart < 0) {
          survivalWaveCountdownStart = gameTime;
        }

        /*
         * Keep the battlefield empty for a full three-second countdown.
         * 0-1s shows 3, 1-2s shows 2, and 2-3s shows 1.
         */
        if (gameTime - survivalWaveCountdownStart >= 3) {
          startNextSurvivalWave();
        }
      } else {
        survivalWaveCountdownStart = -1;
      }
      return;
    }

    const teacherCap = getSurvivalTeacherCap();

    if (
      gameTime >= survivalNextSpawnAt &&
      teachers.length < teacherCap
    ) {
      const waveSize = getSurvivalSpawnWaveSize();
      const openSlots = teacherCap - teachers.length;
      const spawnCount = Math.min(waveSize, openSlots);

      let spawned = 0;
      for (let i = 0; i < spawnCount; i++) {
        if (createAdditionalTeacher(survivalTeacherSerial)) {
          survivalTeacherSerial++;
          spawned++;
        }
      }

      survivalNextSpawnAt += SURVIVAL_SPAWN_INTERVAL;

      if (spawned > 0 && survivalNextSpawnAt < gameTime) {
        survivalNextSpawnAt = gameTime + SURVIVAL_SPAWN_INTERVAL;
      }
    }
    return;
  }

  // Cheat mode bypasses the normal 60-second stagger and fills the roster now.
  if (instantFiveTeachersMode) {
    while (teachers.length < 5) {
      if (!createAdditionalTeacher(teachers.length)) break;
    }
    return;
  }

  while (
    teachers.length < 5 &&
    gameTime >= teachers.length * CLASSIC_TEACHER_SPAWN_INTERVAL
  ) {
    if (!createAdditionalTeacher(teachers.length)) break;
  }
}

/* ============================================================
   HELPERS
============================================================ */

function centerOf(p) {
  return Number.isFinite(p._centerX)
    ? p._centerX
    : p.x + p.w / 2;
}

function platformUnderJumpPad(pad) {

  let bestPlatform = -1;
  let bestOverlap = 0;

  for (let i = 0; i < platforms.length; i++) {

    const p = platforms[i];

    const overlapLeft =
      Math.max(p.x, pad.x);

    const overlapRight =
      Math.min(p.x + p.w, pad.x + pad.w);

    const overlap =
      Math.max(0, overlapRight - overlapLeft);

    const padBottom =
      pad.y + pad.h;

    /*
     * Pads are drawn directly on top of their platform.
     * Use a small tolerance so this still works if a map positions
     * the pad a few pixels above/below the exact platform surface.
     */
    const sitsOnPlatform =
      Math.abs(padBottom - p.y) <= 8;

    if (
      sitsOnPlatform &&
      overlap > bestOverlap
    ) {
      bestOverlap = overlap;
      bestPlatform = i;
    }

  }

  return bestPlatform;
}



function getStudentFloorSection() {

  const sx =
    student.x + student.w / 2;

  let index =
    Math.floor(
      sx / FLOOR_SECTION_WIDTH
    );

  index =
    Math.max(
      0,
      Math.min(
        floorNavigation.length - 1,
        index
      )
    );

  return index;
}


function getTeacherFloorSection() {

  const tx =
    teacher.x + teacher.w / 2;

  let index =
    Math.floor(
      tx / FLOOR_SECTION_WIDTH
    );

  index =
    Math.max(
      0,
      Math.min(
        floorNavigation.length - 1,
        index
      )
    );

  return index;
}


function getJumpTravelTime(fromIndex, toIndex) {

  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= platforms.length ||
    toIndex >= platforms.length
  ) {
    return Infinity;
  }

  const from = platforms[fromIndex];
  const to = platforms[toIndex];

  const verticalDisplacement = to.y - from.y;
  const v0 = -teacher.jump;
  const a = survivalModeActive() ? survivalGravity() * ((teacher.deckGravityUntil||0)>gameplayNow()/1000 ? 2 : 1) : GRAVITY;

  /*
   * Find the descending time at which the teacher reaches the target
   * platform's height.
   */
  const discriminant =
    v0 * v0 +
    2 * a * verticalDisplacement;

  if (discriminant < 0)
    return Infinity;

  const sqrtD = Math.sqrt(discriminant);
  const t1 = (-v0 - sqrtD) / a;
  const t2 = (-v0 + sqrtD) / a;

  const descendingTime = Math.max(t1,t2);
  if (descendingTime <= 0) return Infinity;

  const maxJumpHeight =
    (teacher.jump * teacher.jump) /
    (2 * a);

  if (from.y - to.y > maxJumpHeight)
    return Infinity;

  /*
   * The teacher cannot teleport horizontally. Calculate how far the
   * teacher can actually travel before reaching the target height.
   */
  const horizontalAcceleration = 1000;
  const maxHorizontalSpeed = teacher.speed;
  const accelerationTime =
    maxHorizontalSpeed / horizontalAcceleration;

  let horizontalReach;

  if (descendingTime <= accelerationTime) {

    horizontalReach =
      0.5 *
      horizontalAcceleration *
      descendingTime *
      descendingTime;

  } else {

    horizontalReach =
      0.5 *
      horizontalAcceleration *
      accelerationTime *
      accelerationTime +
      maxHorizontalSpeed *
      (descendingTime - accelerationTime);

  }

  /*
   * The teacher only needs enough movement for the two rectangles to
   * overlap at landing. This is much stricter than the old fixed
   * 430px test.
   */
  const requiredCenterDistance =
    Math.max(
      0,
      Math.abs(
        centerOf(to) -
        centerOf(from)
      ) -
      (from.w + to.w) / 2
    );

  if (requiredCenterDistance > horizontalReach)
    return Infinity;

  return descendingTime;
}


function reachableByJump(fromIndex, toIndex) {

  if (fromIndex === toIndex)
    return true;

  return (
    getJumpTravelTime(
      fromIndex,
      toIndex
    ) !== Infinity
  );
}


/*
 * IMPORTANT:
 *
 * This function is now used only to determine where an entity
 * is ACTUALLY standing/landing.
 *
 * It checks the feet position against the platform surface.
 * It does NOT select a nearby platform merely because the
 * entity happens to be horizontally close to it.
 */

/*
 * TEACHER #5 ROUTE TO A TARGET LEVEL
 *
 * Some maps have several separated platforms on the same elevation.
 * Example: on TOWERS, #5 can spawn/land on the far-left level-1 platform
 * while the only level-2 platform is far to the right. Jumping directly
 * to level 2 is physically impossible.
 *
 * This BFS allows #5 to jump across REACHABLE same-level platforms first,
 * then continue upward. Every hop must pass the exact reachableByJump()
 * physics check used by the real launcher.
 */


function findTeacher4RescueTarget(teacher) {
  const start = teacher.platform;

  if (
    start < 0 ||
    start >= platforms.length
  ) {
    return -1;
  }

  const startLevel = platforms[start].level;
  const studentCenter = student.x + student.w / 2;

  let bestUp = -1;
  let bestUpLevel = startLevel;
  let bestUpDistance = Infinity;

  for (let i = 1; i < platforms.length; i++) {
    if (i === start) continue;
    if (!reachableByJump(start, i) && !isChaosFinalJump(start, i)) continue;

    const level = platforms[i].level;
    if (level <= startLevel) continue;

    const d =
      Math.abs(centerOf(platforms[i]) - studentCenter);

    if (
      level > bestUpLevel ||
      (
        level === bestUpLevel &&
        d < bestUpDistance
      )
    ) {
      bestUp = i;
      bestUpLevel = level;
      bestUpDistance = d;
    }
  }

  if (bestUp >= 0)
    return bestUp;

  /*
   * No upward jump from this perch: reposition on a reachable same-level
   * platform instead of standing still forever.
   */
  let bestSide = -1;
  let bestSideScore = Infinity;

  for (let i = 1; i < platforms.length; i++) {
    if (i === start) continue;
    if (platforms[i].level !== startLevel) continue;
    if (!reachableByJump(start, i)) continue;

    let nearestHigher = Infinity;

    for (let j = 1; j < platforms.length; j++) {
      if (platforms[j].level <= startLevel) continue;

      nearestHigher = Math.min(
        nearestHigher,
        Math.abs(
          centerOf(platforms[i]) -
          centerOf(platforms[j])
        )
      );
    }

    if (nearestHigher < bestSideScore) {
      bestSideScore = nearestHigher;
      bestSide = i;
    }
  }

  return bestSide;
}


function findActiveTeacherHop(startIndex, goalLevel, desiredX, allowLevelSkips) {
  if (
    startIndex < 0 ||
    startIndex >= platforms.length
  ) {
    return -1;
  }

  const startLevel = platforms[startIndex].level;
  const candidates = [];

  for (let i = 1; i < platforms.length; i++) {
    if (i === startIndex) continue;

    const level = platforms[i].level;

    const legalLevel =
      level === startLevel ||
      (
        level > startLevel &&
        (
          allowLevelSkips ||
          level === startLevel + 1
        )
      );

    if (!legalLevel) continue;
    if (level > goalLevel) continue;
    if (!reachableByJump(startIndex, i)) continue;

    const levelProgress =
      Math.max(0, level - startLevel);

    const objectiveDistance =
      Math.abs(centerOf(platforms[i]) - desiredX);

    /*
     * Strongly prefer upward progress. If no upward hop is reachable,
     * choose a same-level stepping stone that moves toward the objective.
     */
    const score =
      -levelProgress * 100000 +
      objectiveDistance;

    candidates.push({
      index: i,
      score
    });
  }

  if (candidates.length === 0)
    return -1;

  candidates.sort(function(a, b) {
    return a.score - b.score;
  });

  return candidates[0].index;
}


function findTeacher5StepTowardLevel(startIndex, goalLevel, desiredX) {
  if (
    startIndex < 0 ||
    startIndex >= platforms.length
  ) {
    return -1;
  }

  const startLevel = platforms[startIndex].level;

  if (startLevel >= goalLevel)
    return -1;

  const previous =
    new Array(platforms.length).fill(-1);

  const visited =
    new Array(platforms.length).fill(false);

  const queue = [startIndex];
  visited[startIndex] = true;

  let found = -1;

  while (queue.length > 0 && found < 0) {
    const current = queue.shift();
    const currentLevel = platforms[current].level;
    const candidates = [];

    for (let i = 1; i < platforms.length; i++) {
      if (visited[i] || i === current)
        continue;

      const candidateLevel =
        platforms[i].level;

      /*
       * #5 may:
       * - move sideways on the SAME elevation using a real jump, or
       * - climb exactly ONE elevation.
       *
       * It never skips above the requested patrol level here.
       */
      const legalLevelStep =
        candidateLevel === currentLevel ||
        candidateLevel === currentLevel + 1;

      if (!legalLevelStep)
        continue;

      if (candidateLevel > goalLevel)
        continue;

      /*
       * Zigzag has one platform per elevation and its launcher explicitly
       * requires +1 elevation, so same-level hops are unnecessary there.
       */
      if (
        currentMapKey === "zigzag" &&
        candidateLevel !== currentLevel + 1
      ) {
        continue;
      }

      if (!reachableByJump(current, i))
        continue;

      candidates.push(i);
    }

    candidates.sort(function(a, b) {
      const levelA = platforms[a].level;
      const levelB = platforms[b].level;

      // Prefer upward progress whenever it is physically available.
      if (levelA !== levelB)
        return levelB - levelA;

      // Otherwise move sideways toward the eventual objective.
      return (
        Math.abs(centerOf(platforms[a]) - desiredX) -
        Math.abs(centerOf(platforms[b]) - desiredX)
      );
    });

    for (const next of candidates) {
      visited[next] = true;
      previous[next] = current;

      if (platforms[next].level === goalLevel) {
        found = next;
        break;
      }

      queue.push(next);
    }
  }

  if (found < 0)
    return -1;

  /*
   * Reconstruct only far enough to return the NEXT hop.
   */
  let step = found;

  while (
    previous[step] >= 0 &&
    previous[step] !== startIndex
  ) {
    step = previous[step];
  }

  return previous[step] === startIndex
    ? step
    : -1;
}


function findPlatform(entity) {

  const entityBottom =
    entity.y + entity.h;

  const entityCenter =
    entity.x + entity.w / 2;

  let best = -1;
  let bestDistance = Infinity;

  for (let i = 0; i < platforms.length; i++) {

    const p = platforms[i];

    const horizontalOverlap =
      entity.x + entity.w > p.x &&
      entity.x < p._right;

    if (!horizontalOverlap)
      continue;

    /*
     * A platform is considered the current platform only when
     * the entity's feet are actually at the platform surface.
     */
    const verticalDistance =
      Math.abs(entityBottom - p.y);

    if (verticalDistance <= 3) {

      const distance =
        Math.abs(
          entityCenter - centerOf(p)
        );

      if (distance < bestDistance) {

        bestDistance = distance;
        best = i;

      }

    }

  }

  return best;
}


/* ============================================================
   PLAYER'S ACTUAL LANDED PLATFORM
============================================================ */

function studentPlatform() {

  /*
   * While airborne, NEVER search for a platform.
   *
   * Pathfinding must use the platform the player last actually
   * landed on. This prevents the teacher from choosing a
   * platform merely because the player is passing above it.
   */
  if (!student.grounded) {

    return student.platformLastLanded;

  }

  /*
   * When grounded, the physics collision system has already
   * recorded the exact platform that was landed on.
   */
  if (
    student.platform >= 0 &&
    student.platform < platforms.length
  ) {

    return student.platform;

  }

  return student.platformLastLanded;
}



/*
 * CHAOS FINAL-JUMP FIX
 *
 * In Chaos:
 *   platform 9  = second-highest platform
 *   platform 10 = highest platform with the top jump pad
 *
 * When the player is bouncing on the top jump pad, studentPlatform()
 * still reports platform 10 through platformLastLanded.  This helper
 * gives that final 9 -> 10 chase jump an explicit rule so the generic
 * route finder can never decide to abandon the climb and walk off.
 */
function isChaosFinalJump(fromIndex, toIndex) {

  return (
    currentMapKey === "chaos" &&
    fromIndex === 9 &&
    toIndex === 10
  );

}


/* ============================================================
   ROBUST UPWARD ROUTING
============================================================ */

/*
 * Build a real route through platforms the teacher can physically
 * reach.  This is more reliable than simply choosing the nearest
 * higher level, especially on CHAOS where several tempting platforms
 * do not form a good route to the top.
 */

/*
 * Reusable pathfinding scratch memory.
 * Teacher pathfinding runs sequentially, so these buffers can be safely
 * reused instead of allocating queue/visited/candidate arrays each decision.
 */
let pathPreviousScratch = new Int16Array(0);
let pathVisitedScratch = new Uint8Array(0);
let pathQueueScratch = new Int16Array(0);
let pathCandidatesScratch = new Int16Array(0);
const pathRouteScratch = [];

function ensurePathScratchCapacity(size) {
  if (pathPreviousScratch.length >= size) return;

  pathPreviousScratch = new Int16Array(size);
  pathVisitedScratch = new Uint8Array(size);
  pathQueueScratch = new Int16Array(size);
  pathCandidatesScratch = new Int16Array(size);
}

function findUpwardRoute(startIndex, goalIndex) {
  const count = platforms.length;

  if (
    startIndex < 0 ||
    goalIndex < 0 ||
    startIndex >= count ||
    goalIndex >= count
  ) {
    return null;
  }

  pathRouteScratch.length = 0;

  if (startIndex === goalIndex) {
    pathRouteScratch.push(startIndex);
    return pathRouteScratch;
  }

  ensurePathScratchCapacity(count);

  pathPreviousScratch.fill(-1, 0, count);
  pathVisitedScratch.fill(0, 0, count);

  const goalLevel = platforms[goalIndex].level;
  const goalCenter = centerOf(platforms[goalIndex]);

  let queueHead = 0;
  let queueTail = 0;

  pathQueueScratch[queueTail++] = startIndex;
  pathVisitedScratch[startIndex] = 1;

  while (queueHead < queueTail) {
    const current = pathQueueScratch[queueHead++];
    const currentLevel = platforms[current].level;
    let candidateCount = 0;

    for (let i = 1; i < count; i++) {
      if (pathVisitedScratch[i] || i === current) continue;

      const candidate = platforms[i];

      if (
        candidate.level <= currentLevel ||
        candidate.level > goalLevel ||
        candidate.level !== currentLevel + 1 ||
        !reachableByJump(current, i)
      ) {
        continue;
      }

      /*
       * Stable insertion sort into the reusable candidate buffer.
       * This preserves the old preference: goal first, then platforms
       * horizontally closest to the goal.
       */
      let insertAt = candidateCount;
      const candidateDistance =
        Math.abs(centerOf(candidate) - goalCenter);

      while (insertAt > 0) {
        const prior = pathCandidatesScratch[insertAt - 1];

        let shouldMovePrior = false;

        if (i === goalIndex) {
          shouldMovePrior = prior !== goalIndex;
        } else if (prior !== goalIndex) {
          const priorDistance =
            Math.abs(centerOf(platforms[prior]) - goalCenter);
          shouldMovePrior = candidateDistance < priorDistance;
        }

        if (!shouldMovePrior) break;

        pathCandidatesScratch[insertAt] = prior;
        insertAt--;
      }

      pathCandidatesScratch[insertAt] = i;
      candidateCount++;
    }

    for (let c = 0; c < candidateCount; c++) {
      const next = pathCandidatesScratch[c];

      pathVisitedScratch[next] = 1;
      pathPreviousScratch[next] = current;

      if (next === goalIndex) {
        let step = goalIndex;

        while (true) {
          pathRouteScratch.push(step);
          if (step === startIndex) break;

          step = pathPreviousScratch[step];
          if (step < 0) {
            pathRouteScratch.length = 0;
            return null;
          }
        }

        pathRouteScratch.reverse();
        return pathRouteScratch;
      }

      pathQueueScratch[queueTail++] = next;
    }
  }

  return null;
}


/*
 * Before jumping, move to the best launch point on the current
 * platform.  The old AI jumped immediately from wherever it landed,
 * which made long CHAOS jumps fail even though the platform-to-platform
 * reachability test said they were possible.
 */
function jumpTakeoffCenter(fromIndex, toIndex) {

  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= platforms.length ||
    toIndex >= platforms.length
  ) {
    return teacher.x + teacher.w / 2;
  }

  const from = platforms[fromIndex];
  const to = platforms[toIndex];

  const margin = 5;
  const minimumCenter =
    from.x + teacher.w / 2 + margin;
  const maximumCenter =
    from.x + from.w - teacher.w / 2 - margin;

  if (minimumCenter > maximumCenter)
    return centerOf(from);

  return Math.max(
    minimumCenter,
    Math.min(
      maximumCenter,
      centerOf(to)
    )
  );
}


/* DODGER: arcade movement only; no immunity or projectile deletion.
 * Sample candidate paths under normal platform gravity and choose a path
 * with fewer predicted overlaps. Shared projectiles include both players.
 */
function dodgerSegmentOverlaps(x0,y0,x1,y1,halfW,halfH) {
  let lo=0,hi=1;
  for (const [start,delta,extent] of [[x0,x1-x0,halfW],[y0,y1-y0,halfH]]) {
    if (Math.abs(delta)<1e-8) { if(Math.abs(start)>extent)return false; continue; }
    const a=(-extent-start)/delta,b=(extent-start)/delta;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    if(lo>hi)return false;
  }
  return true;
}
function dodgerThreats(target, horizon, gravity) {
  const cx=target.x+target.w/2,cy=target.y+target.h/2;
  const result=[];
  for(const [shots,defaultRadius] of [[survivalBullets,4],[conceptPolarityShots,13],
      [conceptJudgmentShots,13],[conceptFlyingCranes,12]]) {
    for(const b of shots) {
      if(!b || !(b.life>0) || b.echoDelay>0 || b.hitTeachers?.includes(target))continue;
      if(!Number.isFinite(b.x)||!Number.isFinite(b.y))continue;
      const vx=Number(b.vx)||0,vy=Number(b.vy)||0;
      const falling=b.weaponKey==='grenadeLauncher'||b.weaponKey==='magmaEruptor';
      const ay=falling?1050*(b.weaponKey==='magmaEruptor'&&typeof extrasStage==='function'?1+.12*extrasStage('magmaEruptor'):1):0;
      const radius=Math.max(defaultRadius,b.r||0,b.auraRadius||0)+4;
      const life=Math.min(horizon,b.life);
      const reachX=radius+target.w/2+Math.abs(vx)*life+(target.speed||0)*life+12;
      const reachY=radius+target.h/2+Math.abs(vy)*life+Math.max(Math.abs(target.vy||0),target.jump||0)*life+(gravity+ay)*life*life/2+12;
      if(Math.abs(b.x-cx)>reachX||Math.abs(b.y-cy)>reachY)continue;
      result.push({x:b.x,y:b.y,vx,vy,ay,radius,life});
    }
  }
  return result;
}
function dodgerPathRisk(target, threats, destination, immediateDirection, jump, gravity, horizon) {
  let x=target.x+target.w/2,y=target.y+target.h/2;
  let vx=immediateDirection===null?(target.vx||0):immediateDirection*target.speed;
  let vy=jump?-Math.max(590,target.jump*.84):(target.vy||0),grounded=target.grounded&&!jump;
  const halfW=target.w/2,halfH=target.h/2,hit=new Set();
  let first=Infinity,exposure=0;
  for(let t=0;t<horizon-1e-6;) {
    const step=Math.min(.04,horizon-t),next=t+step,oldX=x,oldY=y;
    const direction=immediateDirection===null?(Math.abs(destination-x)>7?Math.sign(destination-x):0):immediateDirection;
    if(direction)vx=Math.max(-target.speed,Math.min(target.speed,vx+direction*1000*step));
    else vx*=Math.pow(.05,step);
    x=Math.max(halfW,Math.min(W-halfW,x+vx*step));
    // One-way platforms: jump through from below, land when descending.
    vy+=gravity*step;y+=vy*step;grounded=false;
    if(vy>=0) {
      let top=Infinity;
      for(const p of platforms)if(x+halfW>p.x&&x-halfW<p.x+p.w&&oldY+halfH<=p.y+2&&y+halfH>=p.y)top=Math.min(top,p.y);
      if(top<Infinity){y=top-halfH;vy=0;grounded=true;}
    }
    for(const b of threats) {
      if(t>=b.life)continue;
      const end=Math.min(next,b.life),f=(end-t)/step;
      const bx0=b.x+b.vx*t,by0=b.y+b.vy*t+.5*b.ay*t*t;
      const bx1=b.x+b.vx*end,by1=b.y+b.vy*end+.5*b.ay*end*end;
      if(dodgerSegmentOverlaps(bx0-oldX,by0-oldY,bx1-(oldX+(x-oldX)*f),by1-(oldY+(y-oldY)*f),halfW+b.radius,halfH+b.radius)){
        hit.add(b);first=Math.min(first,t);exposure+=end-t;
      }
    }
    t=next;
  }
  return {count:hit.size,first,exposure};
}
function updateDodgerProjectileEvasion(target,dt,chaseX) {
  if(!survivalModeActive()||!target.dodger||target.labDummy)return null;
  target.dodgerTimer=Math.max(0,(target.dodgerTimer||0)-dt);
  target.dodgerThink=Math.max(0,(target.dodgerThink||0)-dt);
  const release=()=>{
    if(target.dodgerTimer>0){target.decisionTimer=0;target.committedJumpTarget=-1;}
    target.dodgerTimer=0;return null;
  };
  if(target.fanKnockbackTimer>0||target.polariousRecoilTime>0||target.lightningParalysis>0)return release();
  const center=target.x+target.w/2;
  const aim=dir=>Math.max(target.w/2,Math.min(W-target.w/2,center+dir*125));
  if(target.dodgerThink>0)return target.dodgerTimer>0?aim(target.dodgerDirection):null;
  target.dodgerThink=.055;
  // Hunter-style anticipation and short evasive leaps; unlike a Hunter,
  // the Dodger's default route is always the shared player chase route.
  const horizon=.8,gravity=survivalGravity(),threats=dodgerThreats(target,horizon,gravity);
  if(!threats.length)return release();
  // Always reassess the actual chase route, NOT the last dodge direction.
  const baseline=dodgerPathRisk(target,threats,chaseX,null,false,gravity,horizon);
  if(!baseline.count)return release();
  const canJump=target.grounded&&target.jumpCooldown<=0&&!(target.pixelBeamJumpLockRemaining>0);
  const toward=Math.sign(chaseX-center)||Math.sign(target.vx)||1;
  // Keep moving forward when possible. Retreat only to avoid a collision.
  const options=[];
  if(canJump)options.push({d:toward,jump:true});
  options.push({d:toward,jump:false});
  if(canJump)options.push({d:-toward,jump:true});
  options.push({d:-toward,jump:false});
  let best=null,bestRisk=baseline;
  for(const option of options){
    if((option.d<0&&center<=target.w/2+2)||(option.d>0&&center>=W-target.w/2-2))continue;
    const risk=dodgerPathRisk(target,threats,chaseX,option.d,option.jump,gravity,horizon);
    if(risk.count<bestRisk.count||(risk.count===bestRisk.count&&risk.first>bestRisk.first+.039)||
      (risk.count===bestRisk.count&&Math.abs(risk.first-bestRisk.first)<.039&&risk.exposure<bestRisk.exposure-.02)){
      best=option;bestRisk=risk;
      if(!risk.count)break;
    }
  }
  if(!best)return release();
  target.dodgerDirection=best.d;target.dodgerTimer=.42;
  target.vx=best.d*target.speed;
  if(best.jump){
    target.vy=-Math.max(590,target.jump*.84);target.grounded=false;target.jumpCooldown=.60;
    target.committedJumpTarget=-1;target.decisionTimer=0;
  }
  return aim(best.d);
}

/* ============================================================
   HUNTER PROJECTILE EVASION
   Predict incoming shots and briefly override flee steering. Hunters
   leap over horizontal fire and sidestep while already airborne.
   This is movement-based dodging: bullets still deal normal damage.
============================================================ */
function updateHunterProjectileEvasion(target, dt) {
  if (!survivalModeActive() || !target.hunter || target.labDummy) return null;

  target.hunterDodgeCooldown = Math.max(0, (target.hunterDodgeCooldown || 0) - dt);
  target.hunterDodgeTimer = Math.max(0, (target.hunterDodgeTimer || 0) - dt);

  const centerX = target.x + target.w / 2;
  const centerY = target.y + target.h / 2;
  let nearestThreat = null;
  let soonest = Infinity;

  // Look ahead up to 0.8 seconds using relative projectile / Hunter motion.
  // Include vertically moving and returning shots, not just horizontal ones.
  if (target.hunterDodgeCooldown <= 0) {
    for (const bullet of survivalBullets) {
      if (!bullet || bullet.life <= 0 || (bullet.echoDelay || 0) > 0) continue;
      if (bullet.hitTeachers && bullet.hitTeachers.includes(target)) continue;
      const vx = Number(bullet.vx) || 0;
      const vy = Number(bullet.vy) || 0;
      const rx = bullet.x - centerX;
      const ry = bullet.y - centerY;
      const relativeVX = vx - (target.vx || 0);
      const relativeVY = vy - (target.grounded ? 0 : (target.vy || 0));
      const relativeSpeedSq = relativeVX ** 2 + relativeVY ** 2;
      if (relativeSpeedSq < 100) continue;

      const time = Math.max(0, Math.min(0.8,
        -(rx * relativeVX + ry * relativeVY) / relativeSpeedSq));
      if (time > (bullet.life || 0)) continue;
      // Do not react to shots that are already travelling away.
      if (rx * relativeVX + ry * relativeVY >= 0 && time === 0) continue;

      const futureBulletX = bullet.x + vx * time;
      const futureBulletY = bullet.y + vy * time;
      const futureHunterX = centerX + (target.vx || 0) * time;
      const futureHunterY = centerY + (target.grounded
        ? 0
        : (target.vy || 0) * time + 0.5 * GRAVITY * time * time);
      const extra = bullet.splash ? 28 : 14;
      const radius = (bullet.r || 4) + extra;
      if (Math.abs(futureBulletX - futureHunterX) > target.w / 2 + radius ||
          Math.abs(futureBulletY - futureHunterY) > target.h / 2 + radius) continue;

      if (time < soonest) {
        nearestThreat = bullet;
        soonest = time;
      }
    }
  }

  if (nearestThreat) {
    // Follow the shot's travel direction to avoid meeting it head-on;
    // use the opposite side of its current position for vertical shots.
    let direction = Math.sign(nearestThreat.vx || 0) ||
      (centerX < nearestThreat.x ? -1 : 1);
    const platform = target.grounded && target.platform >= 0
      ? platforms[target.platform] : null;
    if (platform) {
      const leftRoom = centerX - (platform.x + target.w / 2 + 8);
      const rightRoom = platform.x + platform.w - target.w / 2 - 8 - centerX;
      if ((direction > 0 ? rightRoom : leftRoom) < 55 &&
          (direction > 0 ? leftRoom : rightRoom) > 25) direction *= -1;
    } else if ((direction > 0 && centerX > W - 65) ||
               (direction < 0 && centerX < 65)) {
      direction *= -1;
    }

    target.hunterDodgeDirection = direction;
    target.hunterDodgeTimer = 0.42;
    target.hunterDodgeCooldown = 0.60;

    if (target.grounded && target.jumpCooldown <= 0) {
      // An evasive leap uses normal gravity and platform collision.
      target.vy = -Math.max(590, target.jump * 0.84);
      target.grounded = false;
      target.jumpCooldown = 0.60;
      target.committedJumpTarget = -1;
      target.decisionTimer = 0;
    }
    // Give the sidestep an immediate response, instead of waiting for
    // the ordinary acceleration to build up from rest.
    target.vx = direction * Math.max(Math.abs(target.vx || 0),
      Math.min(target.speed, 190));
  }

  if (target.hunterDodgeTimer > 0) {
    const direction = target.hunterDodgeDirection || 1;
    let desiredX = centerX + direction * 125;
    if (target.grounded && target.platform >= 0 && platforms[target.platform]) {
      const platform = platforms[target.platform];
      desiredX = Math.max(platform.x + target.w / 2 + 5,
        Math.min(platform.x + platform.w - target.w / 2 - 5, desiredX));
    }
    return Math.max(target.w / 2, Math.min(W - target.w / 2, desiredX));
  }
  return null;
}

/* ============================================================
   TEACHER TARGET SELECTION
============================================================ */

/*
 * HUNTER FLEE PATHFINDING
 *
 * Hunters use the normal teacher movement/jump physics, but reverse the goal:
 * instead of choosing routes toward the student, they choose a physically
 * reachable platform that increases their distance from the student.
 *
 * If no useful platform transition is available, they run toward the far edge
 * of their current platform away from the student's horizontal position.
 */
function setHunterFleeTarget(target) {
  if (!survivalModeActive() || !target || !target.hunter) return false;

  const currentPlatform =
    target.platform >= 0 &&
    target.platform < platforms.length
      ? target.platform
      : (target.grounded ? findPlatform(target) : -1);

  if (currentPlatform < 0) return false;

  const studentCenter = student.x + student.w / 2;
  const current = platforms[currentPlatform];
  const currentDistance =
    Math.abs(centerOf(current) - studentCenter);

  let bestTarget = -1;
  let bestAction = "";
  let bestScore = currentDistance + 70; // require a meaningful escape improvement

  /*
   * Prefer direct, physically reachable jumps that place the Hunter farther
   * from the student. This includes same-level stepping stones and upward
   * platforms, so Hunters can actively escape across the map.
   */
  for (let i = 1; i < platforms.length; i++) {
    if (i === currentPlatform) continue;

    const candidate = platforms[i];
    const candidateDistance =
      Math.abs(centerOf(candidate) - studentCenter);

    if (candidateDistance <= bestScore) continue;

    if (reachableByJump(currentPlatform, i)) {
      bestTarget = i;
      bestAction = "jump";
      bestScore = candidateDistance;
    }
  }

  /*
   * A lower overlapping platform can be reached safely by walking off the
   * current platform. Consider it when it also increases distance.
   */
  for (let i = 0; i < platforms.length; i++) {
    if (i === currentPlatform) continue;

    const candidate = platforms[i];
    if (candidate.level >= current.level) continue;

    const horizontalOverlap =
      candidate.x < current.x + current.w &&
      candidate.x + candidate.w > current.x;

    if (!horizontalOverlap) continue;

    const candidateDistance =
      Math.abs(centerOf(candidate) - studentCenter);

    if (candidateDistance > bestScore) {
      bestTarget = i;
      bestAction = i === 0 ? "hunterFleeFloor" : "drop";
      bestScore = candidateDistance;
    }
  }

  if (bestTarget >= 0) {
    target.targetPlatform = bestTarget;
    target.targetFloorSection = -1;
    target.targetAction = bestAction;
    target.committedJumpTarget =
      bestAction === "jump" ? bestTarget : -1;
    return true;
  }

  /*
   * No better platform is immediately reachable. Stay on this platform and
   * run toward whichever edge is farther from the student.
   */
  target.targetPlatform = currentPlatform;
  target.targetFloorSection = -1;
  target.targetAction = "hunterFlee";
  target.committedJumpTarget = -1;
  return true;
}


/* ============================================================
   TELEPORTER CLASS
============================================================ */

const TELEPORTER_APPROACH_DISTANCE = 200;
const TELEPORTER_WARNING_TIME = 1.0;
const TELEPORTER_APPROACH_COOLDOWN = 5.0;

/*
 * The furthest platform is recalculated from the student's current position.
 * Horizontal distance is used because teacher routing is platform-based.
 */
function getTeleporterFurthestPlatformIndex() {
  if (!platforms.length) return -1;

  const studentCenter = student.x + student.w / 2;
  let bestIndex = 0;
  let bestDistance = -Infinity;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (!p || p.w < 70) continue;

    const distance = Math.abs(centerOf(p) - studentCenter);

    if (distance > bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/*
 * Route a Teleporter toward the ACTUAL furthest platform using ordinary
 * teacher walking, jumping, dropping, gravity, and collision physics.
 */
function setTeleporterFleeTarget(target) {
  if (
    !survivalModeActive() ||
    !target ||
    !target.teleporter ||
    target.teleporterState !== "retreat"
  ) return false;

  const currentPlatform =
    target.platform >= 0 &&
    target.platform < platforms.length
      ? target.platform
      : (target.grounded ? findPlatform(target) : -1);

  if (currentPlatform < 0) return false;

  const goal = getTeleporterFurthestPlatformIndex();
  if (goal < 0) return false;

  target.teleporterFarPlatform = goal;

  if (currentPlatform === goal) {
    target.targetPlatform = goal;
    target.targetFloorSection = -1;
    target.targetAction = "teleporterFlee";
    target.committedJumpTarget = -1;
    return true;
  }

  const current = platforms[currentPlatform];
  const destination = platforms[goal];

  // Direct physically reachable jump.
  if (
    goal > 0 &&
    (
      reachableByJump(currentPlatform, goal) ||
      isChaosFinalJump(currentPlatform, goal)
    )
  ) {
    target.targetPlatform = goal;
    target.targetFloorSection = -1;
    target.targetAction = "jump";
    return true;
  }

  // Destination is above: use the existing upward route graph.
  if (destination.level > current.level) {
    const route = findUpwardRoute(currentPlatform, goal);

    if (route && route.length >= 2) {
      target.targetPlatform = route[1];
      target.targetFloorSection = -1;
      target.targetAction = "jump";
      return true;
    }

    // Recover through the floor if no upward chain starts here.
    if (currentPlatform !== 0) {
      target.targetPlatform = 0;
      target.targetFloorSection = -1;
      target.targetAction = "teleporterFleeFloor";
      target.committedJumpTarget = -1;
      return true;
    }
  }

  // Destination is below: walk/drop toward it when vertically aligned.
  if (destination.level < current.level) {
    const overlap =
      destination.x < current.x + current.w &&
      destination.x + destination.w > current.x;

    target.targetPlatform = overlap && goal > 0 ? goal : 0;
    target.targetFloorSection = -1;
    target.targetAction =
      overlap && goal > 0 ? "drop" : "teleporterFleeFloor";
    target.committedJumpTarget = -1;
    return true;
  }

  /*
   * Same-level platform without a direct jump: use the floor as a transfer
   * route, then climb toward the furthest platform from there.
   */
  if (currentPlatform !== 0) {
    target.targetPlatform = 0;
    target.targetFloorSection = -1;
    target.targetAction = "teleporterFleeFloor";
    target.committedJumpTarget = -1;
    return true;
  }

  target.targetPlatform = currentPlatform;
  target.targetFloorSection = -1;
  target.targetAction = "teleporterFlee";
  target.committedJumpTarget = -1;
  return true;
}

function placeTeleporterOnPlatform(target, platformIndex) {
  if (
    !target ||
    platformIndex < 0 ||
    platformIndex >= platforms.length
  ) return;

  const p = platforms[platformIndex];
  const margin = 5;
  const desiredCenter =
    Math.max(
      p.x + target.w / 2 + margin,
      Math.min(
        p.x + p.w - target.w / 2 - margin,
        centerOf(p)
      )
    );

  target.x = desiredCenter - target.w / 2;
  target.y = p.y - target.h;
  target.vx = 0;
  target.vy = 0;
  target.grounded = true;
  target.platform = platformIndex;
  target.physicalPlatform = platformIndex;
  target.targetPlatform = platformIndex;
  target.targetFloorSection = -1;
  target.targetAction = "teleporterFlee";
  target.committedJumpTarget = -1;
  target.decisionTimer = 0;
  target.jumpCooldown = 0;
}

/*
 * Teleport exactly 200 horizontal pixels from the student whenever the
 * playfield has room. Pick the side with more room, then place the teacher
 * on the vertically-nearest platform that exists at that X coordinate.
 */
function teleportTeleporterNearStudent(target) {
  const studentCenter = student.x + student.w / 2;
  const half = target.w / 2;

  const leftCenter = studentCenter - TELEPORTER_APPROACH_DISTANCE;
  const rightCenter = studentCenter + TELEPORTER_APPROACH_DISTANCE;

  const leftFits =
    leftCenter - half >= -20 &&
    leftCenter + half <= W + 20;
  const rightFits =
    rightCenter - half >= -20 &&
    rightCenter + half <= W + 20;

  let desiredCenter;

  if (leftFits && rightFits) {
    const currentCenter = target.x + target.w / 2;
    desiredCenter =
      Math.abs(currentCenter - leftCenter) >
      Math.abs(currentCenter - rightCenter)
        ? leftCenter
        : rightCenter;
  } else if (leftFits) {
    desiredCenter = leftCenter;
  } else if (rightFits) {
    desiredCenter = rightCenter;
  } else {
    // Defensive fallback for an unusually narrow canvas.
    desiredCenter =
      Math.max(
        half,
        Math.min(W - half, rightCenter)
      );
  }

  let landing = 0;
  let bestVertical = Infinity;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];

    if (
      desiredCenter >= p.x + half &&
      desiredCenter <= p.x + p.w - half
    ) {
      const landingY = p.y - target.h;
      const verticalDistance =
        Math.abs(landingY - student.y);

      if (verticalDistance < bestVertical) {
        bestVertical = verticalDistance;
        landing = i;
      }
    }
  }

  const p = platforms[landing];

  target.x = desiredCenter - half;
  target.y = p.y - target.h;
  target.vx = 0;
  target.vy = 0;
  target.grounded = true;
  target.platform = landing;
  target.physicalPlatform = landing;
  target.targetPlatform = landing;
  target.targetFloorSection = -1;
  target.targetAction = "chase";
  target.committedJumpTarget = -1;
  target.decisionTimer = 0;
  target.jumpCooldown = 0;

  target.teleporterState = "chase";
  target.teleporterCooldown = TELEPORTER_APPROACH_COOLDOWN;
  target.teleporterWarningTimer = 0;
  target.teleporterWarningType = "";
  target.teleporterGotClose = false;
}

function beginTeleporterWarning(target, type) {
  if (!target || !target.teleporter) return;

  if (
    target.teleporterState === "approachWarning" ||
    target.teleporterState === "retreatWarning"
  ) return;

  target.teleporterState =
    type === "approach" ? "approachWarning" : "retreatWarning";
  target.teleporterWarningType = type;
  target.teleporterWarningTimer = TELEPORTER_WARNING_TIME;
  target.vx = 0;
  target.vy = 0;
  target.committedJumpTarget = -1;
}

function scheduleTeleporterRetreat(target) {
  if (
    !survivalModeActive() ||
    !target ||
    !target.teleporter ||
    target.teleporterState !== "chase"
  ) return;

  beginTeleporterWarning(target, "retreat");
}

/*
 * Returns true while a warning freezes normal movement for that frame.
 */
function updateTeleporterState(target, dt) {
  if (!survivalModeActive() || !target || !target.teleporter) return false;

  target.teleporterCooldown =
    Math.max(0, (target.teleporterCooldown || 0) - dt);

  if (
    target.teleporterState === "approachWarning" ||
    target.teleporterState === "retreatWarning"
  ) {
    target.teleporterWarningTimer =
      Math.max(0, (target.teleporterWarningTimer || 0) - dt);

    target.vx = 0;
    target.vy = 0;

    if (target.teleporterWarningTimer <= 0) {
      if (target.teleporterWarningType === "approach") {
        teleportTeleporterNearStudent(target);
      } else {
        const farPlatform = getTeleporterFurthestPlatformIndex();
        placeTeleporterOnPlatform(target, farPlatform);
        target.teleporterState = "retreat";
        target.teleporterWarningType = "";
        target.teleporterWarningTimer = 0;
        target.teleporterGotClose = false;
      }
    }

    return true;
  }

  if (target.teleporterState === "chase") {
    const distance =
      Math.abs(
        (target.x + target.w / 2) -
        (student.x + student.w / 2)
      );

    /*
     * The approach teleport starts at exactly 200 px. It must first close
     * in before the 200 px escape condition can trigger; otherwise it would
     * immediately retreat on the very next frame.
     */
    if (distance < 150) {
      target.teleporterGotClose = true;
    }

    if (target.teleporterGotClose && distance >= 200) {
      beginTeleporterWarning(target, "retreat");
      return true;
    }

    return false;
  }

  /*
   * RETREAT: keep running toward the furthest platform, but the attack
   * teleport is now mandatory. The 1-second warning begins when only
   * 1 second remains on the 5-second timer, so the actual teleport
   * happens at about the 5-second mark even if the Teleporter has not
   * managed to reach the furthest platform yet.
   */
  target.teleporterState = "retreat";

  if (target.teleporterCooldown <= TELEPORTER_WARNING_TIME) {
    beginTeleporterWarning(target, "approach");
    return true;
  }

  return false;
}

// Survival routes may need lateral hops or a different starting ledge.
function survivalReachableHop(start, goal) {
  const n=platforms.length, seen=new Set([start]), queue=[start], first=new Map();
  const score=i=>Math.abs(platforms[i].y-platforms[goal].y)*3 + Math.abs(centerOf(platforms[i])-centerOf(platforms[goal]));
  let best=start;
  for(let k=0;k<queue.length;k++) {
    const from=queue[k];
    for(let to=1;to<n;to++) {
      if(seen.has(to)||platforms[to].y>platforms[from].y||!reachableByJump(from,to)) continue;
      seen.add(to); queue.push(to); first.set(to,from===start?to:first.get(from));
      if(to===goal)return first.get(to);
      if(score(to)<score(best)-1)best=to;
    }
  }
  return best===start?-1:first.get(best);
}

function chooseReachableTarget() {

  /*
   * TELEPORTER ROUTE OVERRIDE:
   * Outside its chase phase, it naturally runs toward the platform furthest
   * from the student.
   */
  if (
    teacher.teleporter &&
    teacher.teleporterState === "retreat" &&
    setTeleporterFleeTarget(teacher)
  ) {
    return;
  }

  /*
   * HUNTER ROUTE OVERRIDE:
   * Hunters always choose escape destinations instead of chase destinations.
   */
  if (teacher.hunter && setHunterFleeTarget(teacher)) {
    return;
  }

  /*
   * RUNNER / CHIPPER ROUTE OVERRIDE:
   * This changes only the destination chosen by the existing pathfinder.
   * Actual movement still uses the exact normal teacher jump/drop physics.
   */
  if (
    (teacher.runner || teacher.chipper) &&
    (
      teacher.runnerState === "ascending" ||
      teacher.runnerState === "descending"
    ) &&
    setRunnerNaturalTarget(teacher)
  ) {
    return;
  }

  /*
   * TEACHER #2: FLOOR-ONLY INTERCEPTOR
   * It never targets elevated platforms. It stays on the bottom floor and
   * races underneath the student's horizontal position.
   */
  if (teacher.floorOnlyInterceptor) {
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
    return;
  }

  /*
   * ROUTE PROGRESSION RULE:
   * teacher.platform means "last CONFIRMED platform landing", not merely
   * a platform the teacher is touching/passing. While airborne, never use
   * findPlatform() to advance the route.
   */
  const currentPlatform =
    teacher.platform >= 0 &&
    teacher.platform < platforms.length
      ? teacher.platform
      : (teacher.grounded ? findPlatform(teacher) : -1);

  if (currentPlatform < 0)
    return;

  if (teacher.grounded)
    teacher.platform = currentPlatform;

  const studentP = studentPlatform();

  if (
    studentP < 0 ||
    studentP >= platforms.length
  ) {
    return;
  }

  /*
   * SAME PLATFORM
   *
   * Chase the player directly. Never use a platform center as the
   * destination because the player may be standing at either end.
   */
  if (currentPlatform === studentP) {

    teacher.targetPlatform = currentPlatform;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "chase";
    return;

  }

  /*
   * FLOOR
   *
   * The floor is always a valid recovery route. Once the teacher is
   * on the floor, it can walk horizontally and jump back up.
   */
  if (studentP === 0) {

    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  const teacherLevel = platforms[currentPlatform].level;
  const studentLevel = platforms[studentP].level;

  /*
   * CHAOS FINAL PLATFORM OVERRIDE
   *
   * If the teacher is on the second-highest Chaos platform and the
   * player is on/bouncing from the top platform's jump pad, ALWAYS
   * commit to the final jump. Do not let the generic route finder
   * replace this with a floor/drop target.
   */
  if (
    isChaosFinalJump(currentPlatform, studentP)
  ) {

    teacher.targetPlatform = 10;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "jump";
    return;

  }

  /*
   * PLAYER IS ABOVE THE TEACHER
   *
   * Find a complete chain of physically reachable upward jumps and
   * commit to the next hop in that chain.  This avoids dead-end or
   * misleading choices on irregular maps such as CHAOS.
   */
  if (studentLevel > teacherLevel) {

    const upwardRoute =
      findUpwardRoute(currentPlatform, studentP);

    if (
      upwardRoute &&
      upwardRoute.length >= 2
    ) {

      teacher.targetPlatform = upwardRoute[1];
      teacher.targetFloorSection = -1;
      teacher.targetAction = "jump";
      return;

    }

    /*
     * If there is no upward chain from the current platform, return
     * to the floor and approach a better starting point.
     */
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  /*
   * PLAYER IS BELOW THE TEACHER
   *
   * THIS IS THE IMPORTANT FIX.
   *
   * Do NOT jump when going downward. A downward jump makes the
   * teacher rise above its current platform and then collide with
   * that same platform again while falling. That is exactly what
   * caused the teacher to become stuck on the upper platform.
   *
   * Instead, walk off the edge of the current platform and let
   * gravity carry the teacher down. If the lower platform overlaps
   * the current platform horizontally, it can be landed on directly.
   */
  if (studentLevel < teacherLevel) {

    let bestLowerIndex = -1;
    let bestLowerScore = Infinity;
    const current = platforms[currentPlatform];
    const studentPlatformCenter = centerOf(platforms[studentP]);

    for (let i = 1; i < platforms.length; i++) {

      if (i === currentPlatform)
        continue;

      const p = platforms[i];

      if (p.level >= teacherLevel)
        continue;

      const horizontalOverlap =
        p.x < current._right &&
        p._right > current.x;

      if (!horizontalOverlap)
        continue;

      const score =
        Math.abs(p.level - studentLevel) * 1000 +
        Math.abs(centerOf(p) - studentPlatformCenter);

      if (score < bestLowerScore) {
        bestLowerScore = score;
        bestLowerIndex = i;
      }

    }

    if (bestLowerIndex >= 0) {

      teacher.targetPlatform = bestLowerIndex;
      teacher.targetFloorSection = -1;
      teacher.targetAction = "drop";
      return;

    }

    /* No lower platform directly underneath: fall to the floor. */
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    return;

  }

  /* Defensive fallback. */
  teacher.targetPlatform = 0;
  teacher.targetFloorSection = getStudentFloorSection();
  teacher.targetAction = "floor";

}

/* ============================================================
   LOWER TARGET
============================================================ */

function chooseLowerTarget() {

  const current =
    teacher.platform;

  if (
    current < 0 ||
    current >= platforms.length
  ) {
    return;
  }

  if (studentPlatform() === 0) {

    teacher.targetPlatform = 0;

    teacher.targetFloorSection =
      getStudentFloorSection();

    return;
  }

  const currentLevel =
    platforms[current].level;

  const desiredLevel =
    platforms[
      studentPlatform()
    ].level;

  let best = -1;
  let bestScore = Infinity;

  for (let i = 1; i < platforms.length; i++) {

    if (i === current)
      continue;

    const p = platforms[i];

    if (p.level >= currentLevel)
      continue;

    /*
     * Never choose a lower platform unless the teacher can actually
     * land on it during a jump.
     */
    const jumpTime =
      getJumpTravelTime(
        current,
        i
      );

    if (jumpTime === Infinity)
      continue;

    const levelDifference =
      Math.abs(
        p.level -
        desiredLevel
      );

    const horizontalDifference =
      Math.abs(
        centerOf(p) -
        (student.x + student.w / 2)
      );

    const score =
      levelDifference * 500 +
      horizontalDifference +
      jumpTime * 100;

    if (score < bestScore) {

      bestScore = score;
      best = i;

    }
  }

  if (best >= 0) {

    teacher.targetPlatform =
      best;

    teacher.targetFloorSection = -1;

  } else {

    /*
     * Do not guess at a platform directly below. Stay on the current
     * platform until a genuinely reachable target exists.
     */
    teacher.targetPlatform =
      current;

    teacher.targetFloorSection = -1;

  }
}/* ============================================================
   COLLISION
============================================================ */

function rectOverlap(a, b) {

  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );

}


/* ============================================================
   PLAYER PHYSICS
============================================================ */

function updateStudent(dt) {
  // Player One in keyboard multiplayer uses its own A/D/W state. Sync it
  // before applying physics so no menu/controller handler can leave stale
  // shared single-player movement flags during a duel.
  if (multiplayerActive()) {
    keys.left = mpKeys.p1Left;
    keys.right = mpKeys.p1Right;
    keys.jump = mpKeys.p1Jump;
  }
  if((student.lightningParalysis||0)>0){student.vx=0;student.vy=0;}

  if (coopActive() && p1RespawnTimer > 0) return;

  student.damageCooldown =
    Math.max(0, (student.damageCooldown || 0) - dt);
  student.commanderShieldTimer = Math.max(0,(student.commanderShieldTimer||0)-dt);

  student.dashCooldown = Math.max(0, student.dashCooldown - dt);
  student.dashFlash = Math.max(0, student.dashFlash - dt);


  if (bossFrozen(1) || bossPlayerDashLocked(1)) dashRequested = false;
  if (dashRequested) {
    if (student.dashCooldown <= 0) {
      const dashDirection =
        Math.abs(student.vx) > 25
          ? Math.sign(student.vx)
          : student.facing;

      student.vx = dashDirection * student.dashSpeed;
      student.dashDuration = DASH_DURATION;
      student.dashCooldown = playerDashCooldown(survivalModeActive() ? survivalWeaponKey : null);
      student.dashFlash = 0.25;
      student.grounded = false;

      addDailyQuestProgress("dash", 1, true);
      addPlayerStat("dashes", 1);
      savePlayerStats();

      burstStarlight(student.x+student.w/2,student.y+student.h/2,16,220);
      playSynthSound("zap", 0.28);
    }
    dashRequested = false;
  }

  if (student.dashDuration > 0) {
    student.dashDuration = Math.max(0, student.dashDuration - dt);
  }

  student.tankKnockbackTimer =
    Math.max(0, (student.tankKnockbackTimer || 0) - dt);

  student.ionRecoilTimer = 0; // Legacy Ion Rifle recoil is disabled.
  student.weaponRecoilTimer =
    Math.max(0, (student.weaponRecoilTimer || 0) - dt);
  student.fanKnockbackTimer =
    Math.max(0, (student.fanKnockbackTimer || 0) - dt);

  /*
   * COSMIC SPRAY MOVEMENT BOOST:
   * While actively holding fire with Cosmic Spray and it is able to shoot,
   * the player gets +50% movement speed and +50% movement acceleration.
   * The boost ends immediately when firing stops, the magazine empties,
   * or a reload begins.
   */
  const cosmicSpraySpeedBoost =
    survivalModeActive() && survivalWeaponKey === "comet" &&
    survivalFireHeld && survivalReloadTimer <= 0 && survivalAmmo > 0;

  const hellfireFiringSpeedBoost =
    survivalModeActive() && survivalWeaponKey === 'heatwaveCannon' &&
    survivalFireHeld && survivalReloadTimer <= 0 && survivalAmmo > 0;

  const quantumCloneSpeedBoost = survivalModeActive() &&
    conceptDeployables.some(d=>(d.key==='quantumDuplicator'||d.key==='paradoxWeaver')&&d.owner===1&&d.life>0);
  const hourglassMeleeSpeedBoost = survivalModeActive() && survivalWeaponKey==='hourglassAges' &&
    conceptDeployables.some(d=>d.key==='hourglassAges'&&d.owner===1&&d.life>0);
  const knotTieSpeedBoost = survivalModeActive() &&
    conceptDeployables.some(d=>d.key==='knotTie'&&d.owner===1&&d.life>0);
  const movementSpeedMultiplier =
    (hourglassMeleeSpeedBoost ? 2 : quantumCloneSpeedBoost ? 2 : knotTieSpeedBoost ? 1.5 : 1) *
    (cosmicSpraySpeedBoost ? 1.50 : 1.00) *
    (hellfireFiringSpeedBoost ? 1.50 : 1.00) *
    (survivalModeActive() && survivalWeaponKey === "rpg" ? 1.25 : 1) *
    (survivalModifier("hyperspeed") ? 1.25 : 1) *
    (duelActive() && student.duelChill>0 ? .25 : 1) *
    (bossModeActive() && bossSlowRemaining > 0 ? 0.45 : 1);

  let direction = 0;

  if (keys.left && !bossFrozen(1))
    direction--;

  if (keys.right && !bossFrozen(1))
    direction++;

  if (bossFrozen(1)) {
    student.vx=0;
  } else if (student.fanKnockbackTimer > 0) {
    student.vx = student.fanKnockbackVX || 0;
    student.fanKnockbackVX *= Math.exp(-7 * dt);
  } else if (student.tankKnockbackTimer > 0) {
    /*
     * NATURAL TANK KNOCKBACK:
     * Keep the knockback as real horizontal velocity and smoothly lose
     * speed through drag. The starting velocity/drag/duration are tuned
     * to travel about 300 px in open space instead of teleporting.
     */
    student.vx *= Math.exp(-3.5 * dt);
  } else if (student.weaponRecoilTimer > 0) {
    /*
     * RAILGUN RECOIL: a large backward velocity impulse with exponential
     * damping. The normal physics and wall/platform collision code still
     * handles movement, so it feels like knockback, never a teleport.
     */
    student.vx *= Math.exp(-5.98 * dt); // 15% stronger recoil damping
  } else {
    if (direction !== 0) {

      student.facing = direction;

      if (student.dashDuration <= 0) {
        student.vx +=
          direction * 1800 * movementSpeedMultiplier * (bossIceUnder(student)?.32:1) * dt;
      }

    } else {
      // Frost Principal's ice keeps your momentum instead of stopping instantly.
      student.vx *= bossIceUnder(student) ? Math.exp(-.7*dt) : Math.pow(0.001,dt);
    }

    if (student.dashDuration <= 0) {
      student.vx =
        Math.max(
          -student.speed * movementSpeedMultiplier,
          Math.min(
            student.speed * movementSpeedMultiplier,
            student.vx
          )
        );
    }
  }


  if (
    keys.jump && !bossFrozen(1) && !bossJumpLocked(1) &&
    student.grounded
  ) {

    student.vy =
      -(duelActive() ? DUEL_JUMP_POWER : bossModeActive() ? BOSS_JUMP_POWER : survivalModeActive() ? SURVIVAL_JUMP_POWER : CLASSIC_JUMP_POWER);

    addPlayerStat("jumps", 1);
    savePlayerStats();

    student.grounded =
      false;

    /*
     * The player is now airborne.
     * Keep platformLastLanded unchanged.
     */
    student.platform = -1;
    /* Starlight normal jump intentionally has no explosion particles. */

  }


  student.vy +=
    survivalGravity() * dt;

  const oldBottom =
    student.y + student.h;

  student.x +=
    student.vx * dt;
  trySurvivalEdgeWrap(student, dt);

  student.y +=
    student.vy * dt;


  if (student.x < 0) {

    student.x = 0;
    student.vx = 0;

  }

  if (student.x + student.w > W) {

    student.x =
      W - student.w;

    student.vx = 0;

  }


  /*
   * Do NOT erase platformLastLanded here.
   *
   * Previously the platform value was effectively lost while
   * airborne, which caused the pathfinder to use the wrong
   * nearby platform.
   */
  student.grounded = false;
  student.platform = -1;


  /*
   * Landing detection:
   *
   * The player must be falling AND their feet must cross the
   * exact top surface of the platform during this frame.
   *
   * The platform is then immediately stored as the actual
   * landed platform.
   */
  if (student.vy >= 0) {

    let landedPlatform = -1;
    let landingY = Infinity;

    for (let i = 0; i < platforms.length; i++) {

      const p = platforms[i];

      const newBottom =
        student.y + student.h;

      const horizontalOverlap =
        student.x + student.w > p.x &&
        student.x < p.x + p.w;

      if (!horizontalOverlap)
        continue;

      if (
        oldBottom <= p.y &&
        newBottom >= p.y
      ) {

        /*
         * If multiple platform tops are crossed in one frame,
         * choose the highest valid surface the player actually
         * reached.
         */
        if (p.y < landingY) {

          landingY = p.y;
          landedPlatform = i;

        }

      }

    }


    if (landedPlatform >= 0) {

      const p =
        platforms[landedPlatform];

      student.y =
        p.y - student.h;

      student.vy = 0;

      student.grounded = true;

      student.platform =
        landedPlatform;

      /*
       * THIS is the only place where the player's last landed
       * platform changes during normal gameplay.
       */
      student.platformLastLanded =
        landedPlatform;

    }

  }


  /*
   * Jump-pad collision:
   * Pads sit on top of a platform, so their bottom edge is the actual
   * bounce surface. Allow a small vertical tolerance so the player
   * cannot miss a pad because of frame-to-frame movement.
   */
  for (const pad of jumpPads) {
    const overlapsPad =
      student.x + student.w > pad.x &&
      student.x < pad.x + pad.w;

    const padSurfaceY = pad.y + pad.h;
    const feetY = student.y + student.h;

    const onPadSurface =
      feetY >= padSurfaceY - 12 &&
      feetY <= padSurfaceY + 10;

    if (
      overlapsPad &&
      onPadSurface &&
      (student.grounded || student.vy >= 0)
    ) {

      /*
       * IMPORTANT PATHFINDING FIX:
       *
       * A player can hit the jump pad BEFORE their feet ever cross
       * the platform top underneath it. In that case the normal landing
       * code never gets a chance to update platformLastLanded.
       *
       * Record the pad's owning platform first, then bounce. The player
       * is airborne immediately afterward, but studentPlatform() will
       * correctly report the platform containing this jump pad.
       */
      const padPlatform =
        platformUnderJumpPad(pad);

      if (padPlatform >= 0) {
        student.platformLastLanded =
          padPlatform;

        student.platform =
          padPlatform;
      }

      student.y = padSurfaceY - student.h;
      student.vy = -pad.power;
      student.grounded = false;

      addDailyQuestProgress("jumpPad", 1, true);
      addPlayerStat("jumpPads", 1);
      savePlayerStats();

      /*
       * The player is now airborne, so platform is cleared. The
       * authoritative platform for pathfinding remains stored in
       * platformLastLanded.
       */
      student.platform = -1;

      student.dashFlash = 0.18;

      /*
       * Performance Mode removes the Celestial jump-pad particle burst.
       * The pad still works exactly the same physically.
       */
      if (!(performanceMode && starlightEquipped())) {
        burstStarlight(
          student.x+student.w/2,
          student.y+student.h,
          18,
          240,
          true
        );
      }

      playSynthSound("zap", 0.28);
      break;
    }
  }


  if (student.y > H + 100) {

    student.x = 140;
    student.y = 450;

    student.vx = 0;
    student.vy = 0;

    student.grounded = false;
    student.platform = -1;

    /*
     * Do not pretend the player landed on another platform.
     * Keep the last real landing.
     */

  }

}


/* ============================================================
   TEACHER PHYSICS + PATHFINDING
============================================================ */



/*
 * TEACHER #4: top-platform shortcut hunter with 500x500 student chase.
 * TEACHER #5: picks the legal next-route platform closest to the student.
 * TEACHER #2 is now the floor-only interceptor.
 * Teacher #1 keeps the original pathfinding unchanged.
 */
function applyTeacher2And3Behavior(teacher) {
  if (!teacher || !teacher.grounded || platforms.length === 0) return;

  const number = teacher.teacherNumber || 1;
  const studentCenter = student.x + student.w / 2;
  let desiredCenter = studentCenter;

  /*
   * TEACHER #4 — TOP PLATFORM SHORTCUT HUNTER
   *
   * #4 normally wants the very highest platform. It scans every platform
   * above its current one and deliberately chooses the highest platform its
   * 1000-power jump can plausibly reach, allowing it to skip route levels.
   * If the student is extremely far from the top area, the same shortcut
   * scan is aimed toward the student instead.
   */
  if (number === 4) {
    let topPlatformIndex = 0;

    for (let i = 1; i < platforms.length; i++) {
      if (
        platforms[i].level > platforms[topPlatformIndex].level ||
        (
          platforms[i].level === platforms[topPlatformIndex].level &&
          platforms[i].y < platforms[topPlatformIndex].y
        )
      ) {
        topPlatformIndex = i;
      }
    }

    const topPlatform = platforms[topPlatformIndex];
    const topCenter = centerOf(topPlatform);

    /*
     * TEACHER #4 GLOBAL 500x500 STUDENT CHASE
     *
     * This must run BEFORE top-three patrol activation. Previously the chase
     * check lived only inside topThreePatrolActive, so #5 could not chase the
     * student until it had already reached the top once.
     */
    const teacher4Center = teacher.x + teacher.w / 2;
    const teacher4VerticalCenter = teacher.y + teacher.h / 2;
    const student4VerticalCenter = student.y + student.h / 2;
    const teacher4StudentX = Math.abs(studentCenter - teacher4Center);
    const teacher4StudentY = Math.abs(
      student4VerticalCenter - teacher4VerticalCenter
    );
    const teacher4ChaseRange = 500;
    const teacher4StudentIsClose =
      teacher4StudentX <= teacher4ChaseRange &&
      teacher4StudentY <= teacher4ChaseRange;

    /*
     * CHAOS FLOOR-START FIX
     *
     * The Chaos floor spans the entire map. The generic reachability math
     * therefore makes distant shortcut platforms look horizontally reachable
     * from the floor even when #4 spawned at the far-left edge.
     *
     * While #5 is physically on Chaos level 0, force its first route step to
     * the nearest level-1 platform. After that first real landing, normal
     * shortcut hunting immediately resumes.
     */
    if (
      currentMapKey === "chaos" &&
      teacher.platform >= 0 &&
      teacher.platform < platforms.length &&
      platforms[teacher.platform].level === 0
    ) {
      const teacherCenter = teacher.x + teacher.w / 2;
      let floorStartTarget = -1;
      let floorStartDistance = Infinity;

      for (let i = 0; i < platforms.length; i++) {
        if (platforms[i].level !== 1) continue;

        const takeoff = jumpTakeoffCenter(teacher.platform, i);
        const walkDistance = Math.abs(takeoff - teacherCenter);
        const studentBias = teacher4StudentIsClose
          ? Math.abs(centerOf(platforms[i]) - studentCenter) * 0.35
          : 0;
        const d = walkDistance + studentBias;

        if (d < floorStartDistance) {
          floorStartDistance = d;
          floorStartTarget = i;
        }
      }

      if (floorStartTarget >= 0) {
        teacher.targetPlatform = floorStartTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        teacher.predictedStudentCenter = centerOf(platforms[floorStartTarget]);
        return;
      }
    }

    /*
     * Once #4 reaches the highest platform, switch permanently into a
     * top-three patrol. It bounces down/up through the three highest
     * platform levels instead of trying to climb any farther.
     */
    if (
      teacher.topThreePatrol &&
      teacher.platform >= 0 &&
      teacher.platform < platforms.length &&
      platforms[teacher.platform].level === topPlatform.level
    ) {
      teacher.topThreePatrolActive = true;
      teacher.topThreePatrolDirection = -1;
    }

    if (
      teacher.topThreePatrolActive &&
      teacher.platform >= 0 &&
      teacher.platform < platforms.length
    ) {
      const currentLevel = platforms[teacher.platform].level;
      const highestLevel = topPlatform.level;
      const lowestPatrolLevel = Math.max(0, highestLevel - 2);

      /*
       * STUDENT-CLOSE OVERRIDE:
       * While #4 is patrolling the top three levels, chase the student when
       * the student is close enough to #5. This restores the old behavior
       * without removing the top-three patrol.
       */
      const teacherCenter = teacher.x + teacher.w / 2;
      const studentVerticalCenter = student.y + student.h / 2;

      // The same global 500x500 chase zone remains active during patrol.
      if (teacher4StudentIsClose) {
        let chaseTarget = -1;
        let chaseScore = Infinity;

        for (let i = 0; i < platforms.length; i++) {
          const candidate = platforms[i];

          // Stay within the top-three patrol zone while chasing.
          if (
            candidate.level < lowestPatrolLevel ||
            candidate.level > highestLevel
          ) continue;

          const candidateCenter = centerOf(candidate);
          const horizontalToStudent = Math.abs(candidateCenter - studentCenter);
          const verticalToStudent = Math.abs(
            (candidate.y + candidate.h / 2) - studentVerticalCenter
          );
          const score = horizontalToStudent + verticalToStudent * 0.75;

          if (score < chaseScore) {
            chaseScore = score;
            chaseTarget = i;
          }
        }

        if (chaseTarget >= 0 && chaseTarget !== teacher.platform) {
          const chaseLevel = platforms[chaseTarget].level;

          teacher.targetPlatform = chaseTarget;
          teacher.targetFloorSection = -1;
          teacher.targetAction =
            chaseLevel > currentLevel ? "jump" :
            chaseLevel < currentLevel ? "drop" : "jump";
          teacher.decisionTimer = 0;
          return;
        }

        /*
         * If the student is on the same patrol platform/level, keep moving
         * directly toward the student's horizontal position.
         */
        if (chaseTarget === teacher.platform) {
          teacher.predictedStudentCenter = studentCenter;
          teacher.targetPlatform = chaseTarget;
          teacher.targetFloorSection = -1;
          teacher.targetAction = "jump";
        }
      }

      if (currentLevel <= lowestPatrolLevel) {
        teacher.topThreePatrolDirection = 1;
      } else if (currentLevel >= highestLevel) {
        teacher.topThreePatrolDirection = -1;
      }

      let patrolLevel = currentLevel + teacher.topThreePatrolDirection;

      // Clamp patrol strictly to the top three levels.
      patrolLevel = Math.max(
        lowestPatrolLevel,
        Math.min(highestLevel, patrolLevel)
      );

      let patrolTarget = -1;
      let patrolScore = Infinity;

      for (let i = 0; i < platforms.length; i++) {
        const candidate = platforms[i];
        if (candidate.level !== patrolLevel) continue;

        const candidateCenter = centerOf(candidate);
        const travel = Math.abs(candidateCenter - teacherCenter);
        const score = travel;

        if (score < patrolScore) {
          patrolScore = score;
          patrolTarget = i;
        }
      }

      if (patrolTarget >= 0) {
        teacher.targetPlatform = patrolTarget;
        teacher.targetFloorSection = -1;

        /*
         * Going upward uses a normal jump. Going downward uses the game's
         * existing drop action so #4 can descend to the next patrol level.
         */
        teacher.targetAction =
          patrolLevel > currentLevel ? "jump" : "drop";
        teacher.decisionTimer = 0;
        return;
      }
    }

    const extremelyFarDistance = canvas.width * 0.62;
    const studentFarFromTop =
      Math.abs(studentCenter - topCenter) > extremelyFarDistance;

    desiredCenter =
      teacher4StudentIsClose || studentFarFromTop
        ? studentCenter
        : topCenter;
    teacher.predictedStudentCenter = desiredCenter;

    if (
      teacher.platform >= 0 &&
      teacher.platform < platforms.length
    ) {
      const current = platforms[teacher.platform];
      const teacherCenter = teacher.x + teacher.w / 2;

      /*
       * With jump power 1000, #5 has enough vertical time for aggressive
       * shortcuts. These limits keep targets physically reasonable while
       * still allowing multi-level skips.
       */
      let best = -1;
      let bestLevel = current.level;
      let bestObjectiveDistance = Infinity;

      for (let i = 0; i < platforms.length; i++) {
        const candidate = platforms[i];
        if (candidate.level <= current.level) continue;

        /*
         * CRITICAL: use the exact same physics test as the real jump
         * launcher. This prevents #5 from selecting a shortcut that looks
         * plausible to its AI but that reachableByJump() will later reject.
         */
        const launcherWouldAllow =
          (
            reachableByJump(teacher.platform, i) ||
            isChaosFinalJump(teacher.platform, i)
          ) &&
          (
            currentMapKey !== "zigzag" ||
            candidate.level === current.level + 1
          );

        if (!launcherWouldAllow) continue;

        const candidateCenter = centerOf(candidate);
        const objectiveDistance = Math.abs(candidateCenter - desiredCenter);

        // Take the biggest legal shortcut. Break ties toward the objective.
        if (
          candidate.level > bestLevel ||
          (
            candidate.level === bestLevel &&
            objectiveDistance < bestObjectiveDistance
          )
        ) {
          best = i;
          bestLevel = candidate.level;
          bestObjectiveDistance = objectiveDistance;
        }
      }

      /*
       * ANTI-STALL FALLBACK:
       * If no shortcut is usable from #4's current position, always select
       * a platform exactly one elevation higher. This gives the normal
       * movement code a concrete launch target instead of letting #4 idle.
       */
      if (best < 0) {
        const nextLevel = current.level + 1;
        let fallbackScore = Infinity;

        for (let i = 0; i < platforms.length; i++) {
          const candidate = platforms[i];
          if (candidate.level !== nextLevel) continue;
          if (!reachableByJump(teacher.platform, i)) continue;

          const candidateCenter = centerOf(candidate);
          const launchCenter = jumpTakeoffCenter(teacher.platform, i);
          const travelDistance = Math.abs(launchCenter - teacherCenter);
          const objectiveDistance = Math.abs(candidateCenter - desiredCenter);
          const score = travelDistance * 2.0 + objectiveDistance * 0.10;

          if (score < fallbackScore) {
            fallbackScore = score;
            best = i;
          }
        }
      }

      /*
       * If no direct shortcut or next-level jump works, #4 MUST NOT idle.
       * Use a physically reachable same-level stepping stone or any legal
       * upward hop toward the top/student objective.
       */
      if (best < 0) {
        best =
          findActiveTeacherHop(
            teacher.platform,
            topPlatform.level,
            desiredCenter,
            true
          );
      }

      if (best < 0 && current.level === 0) {
        let approach = -1;
        let approachDistance = Infinity;

        for (let i = 0; i < platforms.length; i++) {
          if (platforms[i].level !== 1) continue;

          const launchCenter = jumpTakeoffCenter(teacher.platform, i);
          const d = Math.abs(launchCenter - teacherCenter);

          if (d < approachDistance) {
            approachDistance = d;
            approach = i;
          }
        }

        if (approach >= 0) {
          best = approach;
        }
      }

      if (best >= 0) {
        teacher.targetPlatform = best;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.decisionTimer = 0;
      }
    }

    return;
  }

  /*
   * TEACHER #5 — 4TH/5TH/6TH-HIGHEST PATROL
   *
   * #5 normally climbs to the 4th-highest platform level, then patrols:
   * 4th-highest -> 5th-highest -> 6th-highest -> 5th-highest -> repeat.
   *
   * Like Teacher #4, the student overrides the patrol whenever the student
   * is within 500px on BOTH X and Y. In that case, the normal route chosen
   * by chooseReachableTarget() is preserved so #5 comes after the student.
   */
  if (
    number === 5 &&
    teacher.platform >= 0 &&
    teacher.platform < platforms.length
  ) {
    let highestLevel = 0;

    for (let i = 0; i < platforms.length; i++) {
      highestLevel = Math.max(highestLevel, platforms[i].level);
    }

    // 1st-highest = highestLevel, so 4th/5th/6th are -3/-4/-5.
    const patrolHighLevel = Math.max(0, highestLevel - 3);
    const patrolMidLevel = Math.max(0, highestLevel - 4);
    const patrolLowLevel = Math.max(0, highestLevel - 5);

    const currentLevel = platforms[teacher.platform].level;
    const teacher5Center = teacher.x + teacher.w / 2;
    const teacher5VerticalCenter = teacher.y + teacher.h / 2;
    const student5VerticalCenter = student.y + student.h / 2;

    const teacher5StudentX =
      Math.abs(studentCenter - teacher5Center);
    const teacher5StudentY =
      Math.abs(student5VerticalCenter - teacher5VerticalCenter);

    /*
     * TEACHER #5 CHASE HYSTERESIS:
     * enter chase at 500x500, but do not leave chase until the student
     * is outside 650x650. This stops rapid patrol/chase flip-flopping.
     */
    if (!teacher.teacher5ChaseActive) {
      if (
        teacher5StudentX <= 500 &&
        teacher5StudentY <= 500
      ) {
        teacher.teacher5ChaseActive = true;
      }
    } else if (
      teacher5StudentX > 650 ||
      teacher5StudentY > 650
    ) {
      teacher.teacher5ChaseActive = false;
    }

    const teacher5StudentIsClose =
      teacher.teacher5ChaseActive;

    if (teacher5StudentIsClose) {
      teacher.middleHighPatrolTarget = -1;
      teacher.predictedStudentCenter = studentCenter;
      return;
    }

    /*
     * CHAOS FLOOR START:
     * Avoid the full-width floor reachability problem. Pick the nearest
     * level-1 takeoff first; after landing, the middle-high patrol logic
     * takes over normally.
     */
    if (currentMapKey === "chaos" && currentLevel === 0) {
      let floorStartTarget = -1;
      let floorStartDistance = Infinity;

      for (let i = 0; i < platforms.length; i++) {
        if (platforms[i].level !== 1) continue;

        const takeoff = jumpTakeoffCenter(teacher.platform, i);
        const d = Math.abs(takeoff - teacher5Center);

        if (d < floorStartDistance) {
          floorStartDistance = d;
          floorStartTarget = i;
        }
      }

      if (floorStartTarget >= 0) {
        teacher.targetPlatform = floorStartTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        teacher.predictedStudentCenter = centerOf(platforms[floorStartTarget]);
        return;
      }
    }

    /*
     * TEACHER #5 HARD PATROL CEILING:
     * When #5 is NOT actively chasing the student, the 3rd-highest
     * platform and everything above it are outside #5's role.
     */
    if (
      !teacher.teacher5ChaseActive &&
      currentLevel > patrolHighLevel
    ) {
      let returnTarget = -1;
      let returnDistance = Infinity;

      for (let i = 1; i < platforms.length; i++) {
        if (platforms[i].level !== patrolHighLevel) continue;

        const d =
          Math.abs(centerOf(platforms[i]) - teacher5Center);

        if (d < returnDistance) {
          returnDistance = d;
          returnTarget = i;
        }
      }

      if (returnTarget >= 0) {
        teacher.middleHighPatrolTarget = returnTarget;
        teacher.targetPlatform = returnTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "drop";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        return;
      }
    }

    /*
     * Reaching the 4th-highest level activates Teacher #5's TRUE
     * three-platform patrol cycle.
     *
     * The next stops are stored explicitly instead of inferred from a
     * direction flag:
     *
     *   4th-highest -> 5th-highest -> 6th-highest
     *               -> 5th-highest -> 4th-highest -> repeat
     *
     * This prevents #5 from bouncing forever between only two levels.
     */
    if (
      teacher.middleHighPatrol &&
      currentLevel === patrolHighLevel &&
      !teacher.middleHighPatrolActive
    ) {
      teacher.middleHighPatrolActive = true;
      teacher.middleHighPatrolStep = 0;
      teacher.middleHighPatrolTarget = -1;
    }

    if (teacher.middleHighPatrolActive) {
      /*
       * Each array entry is the NEXT required patrol stop:
       * step 0 = 5th-highest
       * step 1 = 6th-highest
       * step 2 = 5th-highest
       * step 3 = 4th-highest
       */
      const patrolSequence = [
        patrolMidLevel,
        patrolLowLevel,
        patrolMidLevel,
        patrolHighLevel
      ];

      /*
       * If #5 has arrived at its required stop, advance EXACTLY ONE step.
       * Since the next sequence value differs from the current stop, this
       * cannot advance repeatedly while #5 stands on the same platform.
       */
      let desiredPatrolLevel =
        patrolSequence[teacher.middleHighPatrolStep];

      const reachedExactPatrolTarget =
        teacher.middleHighPatrolTarget < 0 ||
        teacher.platform === teacher.middleHighPatrolTarget;

      if (
        currentLevel === desiredPatrolLevel &&
        reachedExactPatrolTarget
      ) {
        teacher.middleHighPatrolStep =
          (teacher.middleHighPatrolStep + 1) %
          patrolSequence.length;

        desiredPatrolLevel =
          patrolSequence[teacher.middleHighPatrolStep];

        teacher.middleHighPatrolTarget = -1;
        teacher.committedJumpTarget = -1;
      }

      /*
       * A student chase can temporarily carry #5 outside the patrol band.
       * Do not erase the saved patrol step. First return to the nearest
       * edge of the band, then continue the exact sequence where it left off.
       */
      if (currentLevel > patrolHighLevel) {
        desiredPatrolLevel = patrolHighLevel;
        teacher.committedJumpTarget = -1;
      } else if (currentLevel < patrolLowLevel) {
        desiredPatrolLevel = patrolLowLevel;
        teacher.committedJumpTarget = -1;
      }

      let patrolTarget = -1;
      let patrolScore = Infinity;

      /*
       * DESTINATION-LOCKED THREE-LEVEL PATROL
       *
       * Keep using the same exact platform until #5 truly lands on it.
       * This prevents normal target selection from bouncing #5 back to the
       * previous platform before the third patrol stop is completed.
       */
      if (
        teacher.middleHighPatrolTarget >= 0 &&
        teacher.middleHighPatrolTarget < platforms.length &&
        platforms[teacher.middleHighPatrolTarget].level === desiredPatrolLevel
      ) {
        patrolTarget = teacher.middleHighPatrolTarget;
      } else {
        /*
         * Pick the best exact platform on the required level.
         *
         * Prefer a platform reachable by a real jump from the current perch.
         * For downward transitions, #5 deliberately JUMPS toward the lower
         * platform instead of merely walking off an edge. This gives it enough
         * horizontal travel on layouts where the patrol platforms are offset.
         */
        for (let i = 1; i < platforms.length; i++) {
          const candidate = platforms[i];
          if (candidate.level !== desiredPatrolLevel) continue;

          const candidateCenter = centerOf(candidate);
          const travel = Math.abs(candidateCenter - teacher5Center);
          const reachable =
            reachableByJump(teacher.platform, i);

          const score =
            travel + (reachable ? 0 : 100000);

          if (score < patrolScore) {
            patrolScore = score;
            patrolTarget = i;
          }
        }

        /*
         * If a direct jump is impossible while moving upward, use the
         * existing reachable-route helper to find a same-level stepping stone.
         * A stepping stone does NOT advance the patrol sequence.
         */
        if (
          patrolTarget >= 0 &&
          !reachableByJump(teacher.platform, patrolTarget) &&
          desiredPatrolLevel > currentLevel
        ) {
          const step =
            findTeacher5StepTowardLevel(
              teacher.platform,
              desiredPatrolLevel,
              centerOf(platforms[patrolTarget])
            );

          if (step >= 0) {
            teacher.targetPlatform = step;
            teacher.targetFloorSection = -1;
            teacher.targetAction = "jump";
            teacher.committedJumpTarget = -1;
            teacher.decisionTimer = 0;
            return;
          }
        }

        if (
          patrolTarget >= 0 &&
          reachableByJump(teacher.platform, patrolTarget)
        ) {
          teacher.middleHighPatrolTarget = patrolTarget;
        }
      }

      if (
        patrolTarget >= 0 &&
        reachableByJump(teacher.platform, patrolTarget)
      ) {
        teacher.targetPlatform = patrolTarget;
        teacher.targetFloorSection = -1;

        // All three patrol transitions are controlled jumps.
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        return;
      }
    }

    /*
     * Before the patrol begins, follow a REAL physically reachable route
     * toward the 4th-highest level.
     *
     * This fixes #5 freezing on maps such as TOWERS. If the next elevation
     * is too far away from the platform #5 is standing on, #5 first jumps
     * across reachable platforms on the SAME elevation until an upward jump
     * becomes possible.
     */
    if (currentLevel < patrolHighLevel) {
      const patrolObjectiveX = studentCenter;

      let climbTarget =
        findTeacher5StepTowardLevel(
          teacher.platform,
          patrolHighLevel,
          patrolObjectiveX
        );

      /*
       * A complete route may temporarily be unavailable even though a useful
       * local move exists. In that case, take a reachable same-level or
       * one-level-up hop rather than standing still.
       */
      if (climbTarget < 0) {
        climbTarget =
          findActiveTeacherHop(
            teacher.platform,
            patrolHighLevel,
            patrolObjectiveX,
            false
          );
      }

      if (climbTarget >= 0) {
        teacher.targetPlatform = climbTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        teacher.predictedStudentCenter =
          centerOf(platforms[climbTarget]);
        return;
      }

      /*
       * Defensive recovery: if no platform route exists from the current
       * perch, deliberately return to the floor instead of standing still.
       * From the floor, #5's normal floor-start logic can choose a new route.
       */
      if (currentLevel > 0) {
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.targetAction = "floor";
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        return;
      }
    }

    /*
     * If #5 somehow ends up above the 4th-highest level while the student
     * is not close, descend back into its patrol band.
     */
    if (currentLevel > patrolHighLevel) {
      let returnTarget = -1;
      let returnScore = Infinity;

      for (let i = 0; i < platforms.length; i++) {
        if (platforms[i].level !== currentLevel - 1) continue;

        const d = Math.abs(centerOf(platforms[i]) - teacher5Center);
        if (d < returnScore) {
          returnScore = d;
          returnTarget = i;
        }
      }

      if (returnTarget >= 0) {
        teacher.targetPlatform = returnTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "drop";
        teacher.decisionTimer = 0;
      }
    }
  }
}

/*
 * Teacher #3 may only target the immediately next elevation while climbing.
 * This is independent of how far its jump could physically reach.
 */
function enforceTeacher4NextPlatform(teacher) {
  if (!teacher.strictNoShortcuts || !teacher.grounded) return;

  const physicalIndex =
    teacher.physicalPlatform >= 0 &&
    teacher.physicalPlatform < platforms.length
      ? teacher.physicalPlatform
      : findPlatform(teacher);

  if (physicalIndex < 0 || physicalIndex >= platforms.length) return;
  if (teacher.targetAction !== "jump") return;

  const currentLevel = platforms[physicalIndex].level;
  const requiredLevel = currentLevel + 1;
  const teacherCenter = teacher.x + teacher.w / 2;
  const studentCenter = student.x + student.w / 2;

  /*
   * TEACHER #3 STRICT + REACHABLE RULE
   *
   * #3 is still forbidden from skipping levels, but a target on the next
   * level is legal only if its 676-power jump can ACTUALLY reach it.
   */
  if (
    teacher.targetPlatform >= 0 &&
    teacher.targetPlatform < platforms.length &&
    platforms[teacher.targetPlatform].level === requiredLevel &&
    reachableByJump(physicalIndex, teacher.targetPlatform)
  ) {
    return;
  }

  let best = -1;
  let bestScore = Infinity;

  // First choice: a physically reachable platform exactly one level higher.
  for (let i = 1; i < platforms.length; i++) {
    if (platforms[i].level !== requiredLevel) continue;
    if (!reachableByJump(physicalIndex, i)) continue;

    const candidateCenter = centerOf(platforms[i]);
    const towardStudent = Math.abs(candidateCenter - studentCenter);
    const travel = Math.abs(candidateCenter - teacherCenter);
    const score = towardStudent + travel * 0.35;

    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }

  if (best >= 0) {
    teacher.targetPlatform = best;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "jump";
    return;
  }

  /*
   * If the next level is too far away, use a reachable platform on the
   * SAME level as a stepping stone. This is not a shortcut because route
   * progress does not advance; #3 is only repositioning for its next
   * one-level-up jump.
   */
  let steppingStone = -1;
  let steppingScore = Infinity;

  for (let i = 1; i < platforms.length; i++) {
    if (i === physicalIndex) continue;
    if (platforms[i].level !== currentLevel) continue;
    if (!reachableByJump(physicalIndex, i)) continue;

    let distanceToNextLevel = Infinity;

    for (let j = 1; j < platforms.length; j++) {
      if (platforms[j].level !== requiredLevel) continue;

      const distance =
        Math.abs(centerOf(platforms[i]) - centerOf(platforms[j]));

      if (distance < distanceToNextLevel)
        distanceToNextLevel = distance;
    }

    const towardStudent =
      Math.abs(centerOf(platforms[i]) - studentCenter);

    const score =
      distanceToNextLevel +
      towardStudent * 0.15;

    if (score < steppingScore) {
      steppingScore = score;
      steppingStone = i;
    }
  }

  if (steppingStone >= 0) {
    teacher.targetPlatform = steppingStone;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "jump";
    return;
  }

  /*
   * No strict upward route from this perch. Do not leave #3 with an
   * impossible jump target. Return to the floor and rebuild the route.
   */
  if (currentLevel > 0) {
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
  } else {
    /*
     * On the floor, there should normally be a reachable level-1 target.
     * If not, keep #3 moving toward the student instead of freezing.
     */
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
  }
}

function getTeacher5StrictPatrolBand(teacher) {
  if (
    (teacher.teacherNumber || 1) !== 5 ||
    !teacher.middleHighPatrolActive
  ) {
    return null;
  }

  /*
   * Patrol collision and patrol AI must use the SAME chase state.
   * Otherwise one can think #5 is chasing while the other thinks #5
   * is patrolling, which causes the 3rd/4th-highest oscillation.
   */
  if (teacher.teacher5ChaseActive) {
    return null;
  }

  let highestLevel = 0;
  for (let i = 0; i < platforms.length; i++) {
    highestLevel = Math.max(highestLevel, platforms[i].level);
  }

  return {
    high: Math.max(0, highestLevel - 3), // 4th-highest
    mid:  Math.max(0, highestLevel - 4), // 5th-highest
    low:  Math.max(0, highestLevel - 5)  // 6th-highest
  };
}

/*
 * SHIELD TEACHER: The shield wants to face the student, but turning is
 * rate-limited. Once it turns, the opposite side remains exposed for at
 * least 4 seconds, allowing the student to get behind it and land hits.
 */
function updateShieldTeacherFacing(target, dt) {
  if (!target.shield || !survivalModeActive()) return;

  target.shieldFlash = Math.max(0, (target.shieldFlash || 0) - dt);
  target.shieldTurnCooldown = Math.max(0, (target.shieldTurnCooldown || 0) - dt);

  const studentCenter = student.x + student.w / 2;
  const teacherCenter = target.x + target.w / 2;
  const desiredFacing = studentCenter >= teacherCenter ? 1 : -1;

  // Do not turn early, even when the player runs around the shield.
  if (desiredFacing !== target.shieldFacing && target.shieldTurnCooldown <= 0) {
    target.shieldFacing = desiredFacing;
    target.shieldTurnCooldown = 4;
  }
}

function updateTeacher(dt) {
  if(teacher.lightningParalysis>0 && survivalModeActive()){
    teacher.vx=0;teacher.vy=0;
    return;
  }
  if (originalClassicChaseActive()) { classicOriginalUpdateTeacher(dt); return; }
  if (bossModeActive() && teacher.bossType) { updateBossTeacher(teacher, dt); return; }
  if (bossModeActive() && teacher.bossHelper) { updateBossHelper(teacher, dt); return; }
  // The Pixel Beam's slow persists for 1 second after the enemy exits it.
  // Countdown continues even after the beam stops firing or is unequipped.
  if (survivalModeActive()) {
    teacher.pixelBeamSlowRemaining = Math.max(
      0, (teacher.pixelBeamSlowRemaining || 0) - dt
    );
    teacher.pixelBeamJumpLockRemaining = Math.max(
      0, (teacher.pixelBeamJumpLockRemaining || 0) - dt
    );
    // Keep the existing jump cooldown active until the beam's effect ends.
    if (teacher.pixelBeamJumpLockRemaining > 0) {
      teacher.jumpCooldown = Math.max(teacher.jumpCooldown || 0, 0.25);
    }
  }
  if (expansionMode==="lab" && teacher.labDummy) {
    // Practice dummies stay passive but respond to weapon knockback.
    // Keep them supported by their assigned platform instead of running AI.
    const platform = MAPS.lab.platforms[teacher.platform];
    if (teacher.fanKnockbackTimer > 0) {
      teacher.fanKnockbackTimer = Math.max(0, teacher.fanKnockbackTimer-dt);
      teacher.vx = teacher.fanKnockbackVX || 0;
      teacher.fanKnockbackVX *= Math.exp(-7*dt);
    } else {
      teacher.vx *= Math.exp(-7*dt);
    }
    if (platform) {
      teacher.x = Math.max(platform.x, Math.min(platform.x+platform.w-teacher.w,
        teacher.x+teacher.vx*dt));
      teacher.y = platform.y-teacher.h;
    } else {
      teacher.x += teacher.vx*dt;
    }
    teacher.vy=0;
    teacher.grounded=true;
    return;
  }
  const survivalActive = survivalModeActive();
  if(currentGameMode==='survival' && !duelActive() && !bossModeActive()){
    if(teacher.phantomTeacher){
      const t=getCoopTeacherTarget(teacher),cx=teacher.x+teacher.w/2,cy=teacher.y+teacher.h/2;
      const dx=t.x+t.w/2-cx,dy=t.y+t.h/2-cy,d=Math.hypot(dx,dy);
      const speed=(teacher.normalSpeed||240)*.45*(teacher.elementalChill>0?.25:1);
      let ux=d?dx/d:0,uy=d?dy/d:0;
      const threats=dodgerThreats(teacher,.65,0);
      const risk=(vx,vy)=>{
        let hits=0;
        for(const b of threats){
          for(let time=.04;time<=b.life;time+=.04){
            if(Math.abs(b.x+b.vx*time-cx-vx*time)<teacher.w/2+b.radius &&
               Math.abs(b.y+b.vy*time+b.ay*time*time/2-cy-vy*time)<teacher.h/2+b.radius){hits++;break;}
          }
        }
        return hits;
      };
      let moveSpeed=speed,best=risk(ux*speed,uy*speed);
      if(best>0){
        for(const angle of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI*3/4,-Math.PI*3/4,Math.PI]){
          const ax=ux*Math.cos(angle)-uy*Math.sin(angle),ay=ux*Math.sin(angle)+uy*Math.cos(angle);
          if(cx+ax*speed*.3<teacher.w/2||cx+ax*speed*.3>W-teacher.w/2||cy+ay*speed*.3<teacher.h/2||cy+ay*speed*.3>H-teacher.h/2)continue;
          const r=risk(ax*speed*1.5,ay*speed*1.5);
          if(r<best){best=r;teacher.voidDodgeX=ax;teacher.voidDodgeY=ay;moveSpeed=speed*1.5;if(!r)break;}
        }
      }
      if(moveSpeed>speed){ux=teacher.voidDodgeX;uy=teacher.voidDodgeY;}
      teacher.vx=ux*moveSpeed;teacher.vy=uy*moveSpeed;
      const step=moveSpeed>speed?moveSpeed*dt:Math.min(d,moveSpeed*dt);
      teacher.x=Math.max(0,Math.min(W-teacher.w,teacher.x+ux*step));
      teacher.y=Math.max(0,Math.min(H-teacher.h,teacher.y+uy*step));
      return;
    }
  }
  updateShieldTeacherFacing(teacher, dt);
  const classSpeedModifier =
    survivalActive
      ? (teacher.protector ? 1 : teacher.speedster ? (1 + 2 * Math.max(0, Math.min(1, 1 - (Number(teacher.hp) || 0) / (Number(teacher.maxHp) || 200)))) : teacher.commander
          ? 0.25
          : teacher.tank
            ? 0.50
            : teacher.scout
              ? 2.00
              : teacher.shield
                ? 0.80 // Shield Teachers move 20% slower than normal teachers.
                : 1) * (teacher.pixelBeamSlowRemaining > 0
                  ? PIXEL_BEAM_SLOW_FACTOR : 1) * (teacher.elementalChill > 0 ? .25 : 1)
      : 1;
  const cachedStudentCenterX = student.x + student.w / 2;

  if (false && teacher.sniper && survivalModeActive()) {
    const shotTarget = teacher._arenaActualChaseTarget || student;
    teacher.sniperClock = (teacher.sniperClock || 0) - dt;
    if (teacher.sniperClock <= 0 && Math.abs(teacher.x-shotTarget.x)>150) {
      const dx=(shotTarget.x+shotTarget.w/2)-(teacher.x+teacher.w/2);
      const dy=(shotTarget.y+shotTarget.h/2)-(teacher.y+teacher.h/2);
      const mag=Math.hypot(dx,dy)||1;
      expansionSniperShots.push({x:teacher.x+teacher.w/2,y:teacher.y+teacher.h/2,
        vx:dx/mag*525,vy:dy/mag*525,life:3,r:10,
        bornAt:gameTime,glowPhase:Math.random()*Math.PI*2});
      teacher.sniperClock=2.4;
    }
  }
  if (teacher.commander) {
    teacher.commanderAttackCooldown =
      Math.max(0, (teacher.commanderAttackCooldown || 0) - dt);
  }

  /*
   * TELEPORTER STATE MACHINE:
   * Handles the 1-second teleport warnings and chase/retreat transitions.
   */
  if (updateTeleporterState(teacher, dt)) {
    return;
  }

  /*
   * RUNNER / CHIPPER RETREAT:
   * while escaping upward, use the shared highest-platform target override.
   * The instant the teacher reaches the top and heals, normal AI resumes.
   */
  if (updateRunnerRetreat(teacher, dt)) {
    return;
  }

  /*
   * TEACHER #5 HARD FALL RECOVERY
   *
   * If #5 ever gets completely below the playfield, immediately put it
   * safely back on the bottom floor instead of allowing an endless fall.
   */
  if (
    (teacher.teacherNumber || 1) === 5 &&
    teacher.y > canvas.height + 80
  ) {
    const floor = platforms[0];

    teacher.x = Math.max(
      floor.x,
      Math.min(
        floor.x + floor.w - teacher.w,
        teacher.x
      )
    );

    teacher.y = floor.y - teacher.h;
    teacher.vx = 0;
    teacher.vy = 0;
    teacher.grounded = true;
    teacher.platform = 0;
    teacher.physicalPlatform = 0;

    teacher.middleHighPatrolTarget = -1;
    teacher.teacher5ChaseActive = false;
    teacher.committedJumpTarget = -1;
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = -1;
    teacher.targetAction = "chase";
    teacher.decisionTimer = 0;
    teacher.movementStallTimer = 0;

    chooseReachableTarget();
    applyTeacher2And3Behavior(teacher);
  }


  /*
   * ENRAGED TEACHER CYCLE:
   * The teacher stays normal for the first 30 seconds.
   * Then it becomes enraged for 15 seconds, accelerating over
   * 4 seconds to slightly faster than the student's 300 px/s.
   * After that, the 30s calm / 15s enraged cycle repeats forever.
   */
  const cycleTime =
    gameTime % teacher.rageCycleDuration;

  const rageTime =
    cycleTime - teacher.rageStartTime;

  /*
   * ENRAGE IS CLASSIC-ONLY:
   * Survival teachers never become enraged. Survival class speed modifiers
   * such as Tank and Scout continue to work normally.
   */
  teacher.enraged =
    !survivalActive &&
    rageTime >= 0 &&
    rageTime < teacher.rageDuration;

  if (teacher.enraged) {

    const rageProgress =
      Math.max(
        0,
        Math.min(
          1,
          rageTime / teacher.rageRampDuration
        )
      );

    teacher.speed =
      (
        teacher.normalSpeed +
        (teacher.enragedSpeed - teacher.normalSpeed) *
        rageProgress
      ) *
      teacher.speedMultiplier *
      classSpeedModifier;

  } else {

    teacher.speed =
      teacher.normalSpeed *
      teacher.speedMultiplier *
      classSpeedModifier;

  }

  /* Keep the recorded platform tied to actual contact. */
  if (teacher.grounded) {

    const detectedPlatform = findPlatform(teacher);

    /*
     * Do not let Teacher #3's generic contact detection convert an accidental
     * shortcut landing into route progress while an exact hop is committed.
     */
    const preserveTeacher4RoutePlatform =
      teacher.strictNoShortcuts &&
      teacher.committedJumpTarget >= 0 &&
      detectedPlatform >= 0 &&
      detectedPlatform !== teacher.committedJumpTarget;

    if (detectedPlatform >= 0) {
      teacher.physicalPlatform = detectedPlatform;
    }

    if (
      detectedPlatform >= 0 &&
      !preserveTeacher4RoutePlatform
    ) {
      teacher.platform = detectedPlatform;
    }

  }

  /*
   * TEACHER #4 FORCE-DROP RECOVERY:
   * A strict jump lock is ONLY valid when its destination is above the
   * platform Teacher #3 is currently standing on.
   *
   * If the locked destination is below, cancel the jump lock completely and
   * immediately rebuild the route from the platform it is actually standing
   * on. This lets the normal lower-platform/floor logic walk Teacher #3 off
   * the correct edge and drop down instead of repeatedly trying to jump down.
   */
  if (
    teacher.strictNoShortcuts &&
    teacher.grounded &&
    teacher.committedJumpTarget >= 0 &&
    teacher.platform >= 0 &&
    teacher.platform < platforms.length &&
    teacher.committedJumpTarget < platforms.length &&
    platforms[teacher.committedJumpTarget].y > platforms[
      teacher.physicalPlatform >= 0 &&
      teacher.physicalPlatform < platforms.length
        ? teacher.physicalPlatform
        : teacher.platform
    ].y &&
    teacher.targetAction !== "strictDropToLocked"
  ) {
    teacher.committedJumpTarget = -1;
    teacher.targetPlatform = teacher.platform;
    teacher.targetAction = "chase";
    teacher.targetFloorSection = -1;
    teacher.decisionTimer = 0;

    // Recalculate NOW, on this same frame, from the real current platform.
    chooseReachableTarget();
  applyTeacher2And3Behavior(teacher);
  enforceTeacher4NextPlatform(teacher);

    // Safety: a downward destination must never leave #4 in jump mode.
    if (
      teacher.targetPlatform >= 0 &&
      teacher.targetPlatform < platforms.length &&
      platforms[teacher.targetPlatform].y > platforms[teacher.platform].y &&
      teacher.targetAction === "jump"
    ) {
      teacher.targetAction = "drop";
    }
  }

  /*
   * AIRBORNE TARGET LOCK:
   * Once a jump launches, keep its target fixed while the teacher is still
   * in the air. Teacher #3 keeps upward commitments strict, while downward
   * commitments are released above so normal drop routing can take over.
   */
  if (
    teacher.grounded &&
    teacher.committedJumpTarget < 0
  ) {
    chooseReachableTarget();
  applyTeacher2And3Behavior(teacher);
  enforceTeacher4NextPlatform(teacher);
  } else if (
    teacher.committedJumpTarget >= 0
  ) {
    teacher.targetPlatform = teacher.committedJumpTarget;
    teacher.targetFloorSection = -1;

    const committedIsBelow =
      teacher.platform >= 0 &&
      teacher.platform < platforms.length &&
      teacher.committedJumpTarget < platforms.length &&
      platforms[teacher.committedJumpTarget].y > platforms[teacher.platform].y;

    // Never command Teacher #3 to jump toward a platform below its feet.
    teacher.targetAction =
      teacher.strictNoShortcuts && committedIsBelow
        ? "drop"
        : "jump";
  }

  // Teacher #5 is forcibly anchored to floor-routing state every frame.
  if (teacher.floorOnlyInterceptor) {
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;
    teacher.platform = 0;
  }

  let targetCenter;

  /*
   * HUNTER FLEE MOVEMENT:
   * When no better platform jump/drop is available, run toward the edge of
   * the current platform that is farther from the student. This explicitly
   * prevents the shared same-platform chase code from pulling Hunters back
   * toward the player.
   */
  if (
    (
      (
        teacher.hunter &&
        (
          teacher.targetAction === "hunterFlee" ||
          teacher.targetAction === "hunterFleeFloor"
        )
      ) ||
      (
        teacher.teleporter &&
        teacher.teleporterState === "retreat" &&
        (
          teacher.targetAction === "teleporterFlee" ||
          teacher.targetAction === "teleporterFleeFloor"
        )
      )
    ) &&
    teacher.platform >= 0 &&
    teacher.platform < platforms.length
  ) {
    const current = platforms[teacher.platform];
    const studentCenter = cachedStudentCenterX;
    const teacherCenter = teacher.x + teacher.w / 2;

    const leftEscape =
      current.x + teacher.w / 2 + 4;
    const rightEscape =
      current.x + current.w - teacher.w / 2 - 4;

    /*
     * Pick the side opposite the student. If the student is almost directly
     * above the Hunter, use the farther edge from the Hunter's current spot.
     */
    if (Math.abs(studentCenter - teacherCenter) > 8) {
      targetCenter =
        studentCenter < teacherCenter
          ? rightEscape
          : leftEscape;
    } else {
      targetCenter =
        Math.abs(teacherCenter - leftEscape) >
        Math.abs(rightEscape - teacherCenter)
          ? leftEscape
          : rightEscape;
    }
  }

  /*
   * Direct pursuit when sharing a platform.
   *
   * IMPORTANT FOR RUNNERS / CHIPPERS:
   * Do not let same-platform pursuit override an active retreat. A Chipper
   * usually damages the player while both are on the same platform; the old
   * code immediately aimed it back at the player even after the retreat route
   * had correctly selected an upward platform. During "ascending", honor the
   * retreat target/takeoff point instead.
   */
  else if (
    !teacher.hunter &&
    !(teacher.teleporter && teacher.teleporterState === "retreat") &&
    teacher.runnerState === "normal" &&
    teacher.platform >= 0 &&
    teacher.platform === studentPlatform()
  ) {

    targetCenter =
      cachedStudentCenterX;

  }

  /*
   * TEACHER #4 STRICT DOWNWARD RECOVERY
   *
   * If #4 accidentally lands farther along the route and the exact locked
   * platform is below, aim for a horizontal overlap with that locked platform.
   * Once overlapping it, walk off the accidental platform so gravity drops #4
   * onto the locked platform. The shortcut still never counts as route progress.
   */
  else if (
    teacher.strictNoShortcuts &&
    teacher.targetAction === "strictDropToLocked" &&
    teacher.committedJumpTarget >= 0 &&
    teacher.committedJumpTarget < platforms.length
  ) {
    const locked = platforms[teacher.committedJumpTarget];
    const physicalIndex =
      teacher.physicalPlatform >= 0 &&
      teacher.physicalPlatform < platforms.length
        ? teacher.physicalPlatform
        : findPlatform(teacher);

    const physical =
      physicalIndex >= 0 ? platforms[physicalIndex] : null;

    const lockedCenter = centerOf(locked);
    const teacherCenter = teacher.x + teacher.w / 2;

    if (physical) {
      /*
       * First move horizontally until the teacher overlaps the locked
       * platform below. Then continue toward the appropriate edge of the
       * physical platform so it actually falls instead of stopping above it.
       */
      const overlapsLockedHorizontally =
        teacher.x + teacher.w > locked.x + 4 &&
        teacher.x < locked.x + locked.w - 4;

      if (!overlapsLockedHorizontally) {
        targetCenter = lockedCenter;
      } else {
        const leftExit = physical.x - teacher.w / 2 - 8;
        const rightExit = physical.x + physical.w + teacher.w / 2 + 8;

        // Pick the exit that keeps the falling body closest to the locked platform.
        targetCenter =
          Math.abs(leftExit - lockedCenter) <= Math.abs(rightExit - lockedCenter)
            ? leftExit
            : rightExit;
      }
    } else {
      targetCenter = lockedCenter;
    }
  }

  /*
   * FLOOR ROUTE
   *
   * The player's actual X position is the destination. If the teacher
   * is still standing on an elevated platform, it must first walk OFF
   * that platform. If the player's X happens to be inside the current
   * platform, aiming directly at the player would make the teacher
   * stop on the platform forever. In that case, aim just beyond the
   * nearest edge instead so gravity can take over.
   */
  else if (
    teacher.targetAction === "floor" ||
    teacher.targetAction === "hunterFleeFloor" ||
    teacher.targetAction === "teleporterFleeFloor"
  ) {

    const playerCenter =
      (
        teacher.hunter ||
        (teacher.teleporter && teacher.teleporterState === "retreat")
      )
        ? (
            (cachedStudentCenterX) <
            (teacher.x + teacher.w / 2)
              ? canvas.width + 80
              : -80
          )
        : cachedStudentCenterX;

    if (
      teacher.platform > 0 &&
      teacher.grounded
    ) {

      const current =
        platforms[teacher.platform];

      const currentLeft =
        current.x;

      const currentRight =
        current.x + current.w;

      const teacherCenter =
        teacher.x + teacher.w / 2;

      if (
        playerCenter >= currentLeft &&
        playerCenter <= currentRight
      ) {

        /*
         * Player is horizontally above this platform.
         * Walk toward the closer edge, then leave the platform.
         */
        const distanceToLeft =
          Math.abs(teacherCenter - currentLeft);

        const distanceToRight =
          Math.abs(currentRight - teacherCenter);

        if (distanceToLeft <= distanceToRight) {

          targetCenter =
            currentLeft -
            teacher.w / 2 -
            5;

        } else {

          targetCenter =
            currentRight +
            teacher.w / 2 +
            5;

        }

      } else {

        /*
         * Player is outside the platform horizontally.
         * Walking directly toward the player naturally takes the
         * teacher off the platform.
         */
        targetCenter = playerCenter;

      }

    } else {

      /*
       * Already on the floor: pursue the player's actual position,
       * not the center of an arbitrary floor section.
       */
      targetCenter = playerCenter;

    }

  }

  /*
   * DOWNWARD ROUTE:
   * walk to an edge that will put the teacher over the lower target,
   * then let gravity do the descent. Never jump downward.
   */
  else if (
    teacher.targetAction === "drop" &&
    teacher.targetPlatform > 0
  ) {

    const current = platforms[teacher.platform];
    const lower = platforms[teacher.targetPlatform];

    const leftOverlap =
      Math.max(current.x, lower.x);
    const rightOverlap =
      Math.min(current.x + current.w, lower.x + lower.w);

    if (leftOverlap < rightOverlap) {

      /*
       * Move just beyond the nearest current-platform edge that still
       * leads into the lower platform's horizontal span.
       */
      const teacherHalf = teacher.w / 2;
      const currentCenter = centerOf(current);
      const overlapCenter =
        (leftOverlap + rightOverlap) / 2;

      if (overlapCenter < currentCenter) {
        targetCenter = current.x - teacherHalf - 3;
      } else {
        targetCenter = current.x + current.w + teacherHalf + 3;
      }

    } else {

      targetCenter = centerOf(lower);

    }

  }

  /*
   * UPWARD JUMP ROUTE:
   * while grounded, first walk to a reliable takeoff point on the
   * current platform. Once airborne, steer toward the target platform.
   */
  else if (
    teacher.targetPlatform > 0 &&
    teacher.targetAction === "jump"
  ) {

    if (
      teacher.grounded &&
      teacher.platform >= 0 &&
      teacher.platform < platforms.length
    ) {

      targetCenter =
        jumpTakeoffCenter(
          teacher.platform,
          teacher.targetPlatform
        );

    } else {

      targetCenter =
        centerOf(platforms[teacher.targetPlatform]);

    }

  }

  else {

    targetCenter =
      teacher.x + teacher.w / 2;

  }

  // A nearby incoming shot temporarily takes priority over the Hunter's
  // normal flee destination. The existing physics handles the actual leap.
  const hunterDodgeX = updateHunterProjectileEvasion(teacher, dt);
  if (hunterDodgeX !== null) targetCenter = hunterDodgeX;
  // Once a teacher reaches the entrance's supporting platform, walk
  // directly into the device. Without this override, the general platform
  // pathfinder often stops at the anchor or turns away before touching it.
  if (survivalActive && teacher._arenaTravelRoute) {
    const r = teacher._arenaTravelRoute;
    const standingAtEntrance = teacher.grounded &&
      (teacher.platform === r.anchorPlatform ||
       teacher.physicalPlatform === r.anchorPlatform);
    if (r.kind === 'edge') {
      // The floor extends to the edge; crossing the hollow boundary triggers
      // the existing wrap, with its shared 5-second teacher cooldown.
      if (standingAtEntrance) targetCenter = r.id === 'left' ? -30 : W + 30;
    } else if (standingAtEntrance) {
      targetCenter = r.entryX;
    }
  }

  /* TANK / COMMANDER DESCENT COMMITMENT
   * These heavier classes used to recalculate a new edge each frame as
   * their route changed, producing endless left-right movement on ledges.
   * Keep one reachable exit until they actually leave the platform.
   */
  if (teacher.tank || teacher.commander) {
    const standingIndex = teacher.grounded ? teacher.platform : -1;
    const validStanding = standingIndex > 0 && standingIndex < platforms.length;
    const studentIndex = studentPlatform();
    const studentBelow = validStanding && studentIndex >= 0 &&
      studentIndex < platforms.length &&
      platforms[studentIndex].y > platforms[standingIndex].y + 12;
    const specialTravel = !!teacher._arenaTravelRoute ||
      (teacher.teleporter && teacher.teleporterState === "retreat") ||
      (teacher.runnerState && teacher.runnerState !== "normal") ||
      teacher.hunter;
    if (!validStanding || !studentBelow || specialTravel) {
      teacher._heavyExitPlatform = -1;
      teacher._heavyExitSide = 0;
    } else {
      const ledge = platforms[standingIndex];
      const center = teacher.x + teacher.w / 2;
      const leftExit = ledge.x - teacher.w / 2 - 14;
      const rightExit = ledge.x + ledge.w + teacher.w / 2 + 14;
      const leftUsable = leftExit >= -10;
      const rightUsable = rightExit <= W + 10;
      if (leftUsable || rightUsable) {
        if (teacher._heavyExitPlatform !== standingIndex ||
            !teacher._heavyExitSide ||
            (teacher._heavyExitSide < 0 && !leftUsable) ||
            (teacher._heavyExitSide > 0 && !rightUsable)) {
          const studentX = cachedStudentCenterX;
          const leftCost = Math.abs(center-leftExit) + Math.abs(studentX-leftExit)*0.12;
          const rightCost = Math.abs(center-rightExit) + Math.abs(studentX-rightExit)*0.12;
          teacher._heavyExitSide = !leftUsable ? 1 :
            !rightUsable ? -1 : leftCost <= rightCost ? -1 : 1;
          teacher._heavyExitPlatform = standingIndex;
        }
        // Only descend when the player is below; don't force a jump back up.
        teacher.targetAction = "floor";
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.committedJumpTarget = -1;
        targetCenter = teacher._heavyExitSide < 0 ? leftExit : rightExit;
        teacher._escapePlatform = -1;
      }
    }
  }

  /* UNIVERSAL PLATFORM ESCAPE: An elevated teacher must never wait
   * directly over a student on a lower platform. Route to a real edge,
   * even when a special AI or stale route mistakenly chooses "chase". */
  if (teacher.grounded && teacher.platform > 0 &&
      teacher.platform < platforms.length &&
      !teacher.hunter &&
      !(teacher.teleporter && teacher.teleporterState === "retreat") &&
      !(teacher.runnerState && teacher.runnerState !== "normal") &&
      !teacher.strictNoShortcuts &&
      !((teacher.tank || teacher.commander) && teacher._heavyExitPlatform === teacher.platform)) {
    const standing = platforms[teacher.platform];
    const studentP = studentPlatform();
    if (studentP >= 0 && studentP < platforms.length &&
        platforms[studentP].y > standing.y + 12 &&
        (teacher.targetAction === "chase" ||
         teacher.targetAction === "floor" ||
         teacher.targetAction === "drop")) {
      const leftExit = standing.x - teacher.w / 2 - 12;
      const rightExit = standing.x + standing.w + teacher.w / 2 + 12;
      const currentX = teacher.x + teacher.w / 2;
      const desiredX = cachedStudentCenterX;
      // Choose the exit nearest to the teacher, preferring the side
      // toward the player when both exits are similarly far away.
      const leftCost = Math.abs(currentX - leftExit) +
        Math.abs(desiredX - leftExit) * 0.20;
      const rightCost = Math.abs(currentX - rightExit) +
        Math.abs(desiredX - rightExit) * 0.20;
      const preferredSide = leftCost <= rightCost ? -1 : 1;
      if (teacher._escapePlatform !== teacher.platform ||
          teacher._escapeSide === undefined) {
        teacher._escapePlatform = teacher.platform;
        teacher._escapeSide = preferredSide;
      }
      targetCenter = teacher._escapeSide < 0 ? leftExit : rightExit;
    } else {
      teacher._escapePlatform = -1;
    }
  }

  /* ALL TEACHERS ANTI-STALL: if a teacher is motionless on an elevated
   * platform while the player is below, flip its exit side instead of
   * repeatedly recalculating the same unusable destination. */
  if (teacher.grounded && teacher.platform > 0 &&
      teacher.platform < platforms.length &&
      studentPlatform() >= 0 &&
      platforms[studentPlatform()].y > platforms[teacher.platform].y + 12 &&
      !teacher.strictNoShortcuts && !teacher.hunter &&
      !((teacher.tank || teacher.commander) && teacher._heavyExitPlatform === teacher.platform) &&
      !(teacher.teleporter && teacher.teleporterState === "retreat")) {
    const dx = Math.abs(teacher.x - (teacher._escapeLastX ?? teacher.x));
    if (dx < 1.5) teacher._escapeStall = (teacher._escapeStall || 0) + dt;
    else teacher._escapeStall = 0;
    teacher._escapeLastX = teacher.x;
    if (teacher._escapeStall > 0.8 && teacher._escapePlatform === teacher.platform) {
      teacher._escapeSide *= -1;
      teacher._escapeStall = 0;
      teacher.decisionTimer = 0;
      teacher.committedJumpTarget = -1;
      teacher.targetAction = "floor";
      teacher.targetPlatform = 0;
      const p = platforms[teacher.platform];
      targetCenter = teacher._escapeSide < 0
        ? p.x - teacher.w / 2 - 12
        : p.x + p.w + teacher.w / 2 + 12;
    }
  } else {
    teacher._escapeStall = 0;
    teacher._escapeLastX = teacher.x;
  }

  if (survivalActive && teacher.grounded && teacher.platform>0 &&
      teacher.targetAction==="floor" && !teacher._arenaTravelRoute && !teacher.hunter &&
      !(teacher.teleporter && teacher.teleporterState==="retreat")) {
    const p=platforms[teacher.platform];
    const left=p.x-teacher.w/2-8, right=p.x+p.w+teacher.w/2+8;
    if(teacher._routeExitPlatform!==teacher.platform) {
      teacher._routeExitPlatform=teacher.platform;
      teacher._routeExitSide=left<0?1:right>W?-1:Math.abs(targetCenter-left)<Math.abs(targetCenter-right)?-1:1;
    }
    targetCenter=teacher._routeExitSide<0?left:right;
  } else if(!teacher.grounded || teacher.targetAction!=="floor") teacher._routeExitPlatform=-1;

  const dodgerCenter = updateDodgerProjectileEvasion(teacher, dt, targetCenter);
  if (dodgerCenter !== null) targetCenter = dodgerCenter;

  const teacherCenter =
    teacher.x + teacher.w / 2;

  const horizontalDifference =
    targetCenter - teacherCenter;

  /*
   * #4 ANTI-STALL WATCHDOG:
   * If #4 is grounded, has somewhere to go, but remains almost motionless,
   * force a fresh route calculation instead of allowing a stale state to
   * survive indefinitely.
   */
  /*
   * TEACHER #3 ANTI-STALL WATCHDOG
   *
   * If #3 is grounded, not touching the student, and effectively motionless
   * for too long, throw away the stale route and calculate a fresh strict
   * reachable move. This prevents one bad target from freezing #3 forever.
   */
  if (
    (teacher.teacherNumber || 1) === 3 &&
    teacher.grounded
  ) {
    const teacher3Center = teacher.x + teacher.w / 2;
    const student3Center = cachedStudentCenterX;
    const teacher3NotAtStudent =
      Math.abs(student3Center - teacher3Center) > 45;

    if (
      teacher3NotAtStudent &&
      Math.abs(teacher.vx) < 4
    ) {
      teacher.strictMovementStallTimer =
        (teacher.strictMovementStallTimer || 0) + dt;
    } else {
      teacher.strictMovementStallTimer = 0;
    }

    if (teacher.strictMovementStallTimer > 0.45) {
      teacher.committedJumpTarget = -1;
      teacher.targetPlatform = teacher.platform;
      teacher.targetFloorSection = -1;
      teacher.targetAction = "chase";
      teacher.decisionTimer = 0;
      teacher.strictMovementStallTimer = 0;

      chooseReachableTarget();
      applyTeacher2And3Behavior(teacher);
      enforceTeacher4NextPlatform(teacher);
    }
  }

  /*
   * TEACHER #4/#5 REAL MOVEMENT WATCHDOG
   *
   * Detect actual position change, not merely velocity/target state.
   * If either custom teacher remains grounded in essentially the same spot
   * for 0.55s, force a concrete physically reachable hop.
   */
  if (
    ((teacher.teacherNumber || 1) === 4 ||
     (teacher.teacherNumber || 1) === 5) &&
    teacher.grounded
  ) {
    const movedDx =
      teacher.x - (teacher.activeMovementLastX ?? teacher.x);
    const movedDy =
      teacher.y - (teacher.activeMovementLastY ?? teacher.y);
    const movedDistanceSq =
      movedDx * movedDx + movedDy * movedDy;

    if (movedDistanceSq < 4) {
      teacher.activeMovementStillTimer =
        (teacher.activeMovementStillTimer || 0) + dt;
    } else {
      teacher.activeMovementStillTimer = 0;
      teacher.activeMovementLastX = teacher.x;
      teacher.activeMovementLastY = teacher.y;
    }

    if (teacher.activeMovementStillTimer > 0.55) {
      const number = teacher.teacherNumber || 1;
      const currentIndex = teacher.platform;
      let forcedHop = -1;

      if (
        currentIndex >= 0 &&
        currentIndex < platforms.length
      ) {
        let highestLevel = 0;
        for (let i = 0; i < platforms.length; i++) {
          highestLevel = Math.max(highestLevel, platforms[i].level);
        }

        const objectiveX =
          cachedStudentCenterX;

        const goalLevel =
          number === 4
            ? highestLevel
            : Math.max(0, highestLevel - 3);

        forcedHop =
          findActiveTeacherHop(
            currentIndex,
            goalLevel,
            objectiveX,
            number === 4
          );
      }

      teacher.committedJumpTarget = -1;
      teacher.decisionTimer = 0;
      teacher.activeMovementStillTimer = 0;
      teacher.activeMovementLastX = teacher.x;
      teacher.activeMovementLastY = teacher.y;

      if (number === 5) {
        /*
         * #5's locked 4/5/6 state machine owns its rescue decision.
         * Do not inject an unrelated watchdog hop, because that was able
         * to fight the patrol and create 3rd/4th-highest oscillation.
         */
        teacher.committedJumpTarget = -1;
        teacher.decisionTimer = 0;
        chooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      } else if (forcedHop >= 0) {
        teacher.targetPlatform = forcedHop;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
      } else {
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.targetAction = "floor";
      }
    }
  }

  if (
    ((teacher.teacherNumber || 1) === 4 ||
     (teacher.teacherNumber || 1) === 5) &&
    teacher.grounded
  ) {
    if (
      Math.abs(teacher.vx) < 4 &&
      Math.abs(horizontalDifference) <= 7 &&
      teacher.targetAction === "jump" &&
      teacher.jumpCooldown <= 0
    ) {
      teacher.movementStallTimer =
        (teacher.movementStallTimer || 0) + dt;
    } else {
      teacher.movementStallTimer = 0;
    }

    if (teacher.movementStallTimer > 0.35) {
      teacher.committedJumpTarget = -1;
      teacher.decisionTimer = 0;
      teacher.movementStallTimer = 0;

      if ((teacher.teacherNumber || 1) === 5) {
        /*
         * Preserve #5's patrol step/lock and let its own state machine
         * select the next legal 4/5/6 move.
         */
        chooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      } else {
        teacher.targetPlatform = teacher.platform;
        teacher.targetAction = "chase";
        teacher.targetFloorSection = -1;
        chooseReachableTarget();
        applyTeacher2And3Behavior(teacher);
      }
    }
  }

  /*
   * TEACHER #4 HARD UNSTUCK
   *
   * The normal route planner remains #4's main AI. But if #4 is grounded
   * and its real X/Y position has barely changed for 0.8 seconds, do not
   * keep recycling the same stale target. Pick a physically reachable
   * rescue target and launch immediately.
   *
   * This specifically fixes the Chaos case where #4 can sit forever on
   * a low platform even though an upward route exists.
   */
  if (
    (teacher.teacherNumber || 1) === 4 &&
    teacher.grounded
  ) {
    const actualDx =
      teacher.x - (teacher.activeMovementLastX ?? teacher.x);
    const actualDy =
      teacher.y - (teacher.activeMovementLastY ?? teacher.y);
    const actualMovementSq =
      actualDx * actualDx + actualDy * actualDy;

    if (actualMovementSq < 2.25) {
      teacher.teacher4HardStallTimer =
        (teacher.teacher4HardStallTimer || 0) + dt;
    } else {
      teacher.teacher4HardStallTimer = 0;
    }

    if (
      teacher.teacher4HardStallTimer > 0.8 &&
      teacher.jumpCooldown <= 0
    ) {
      const rescueTarget =
        findTeacher4RescueTarget(teacher);

      if (rescueTarget >= 0) {
        const rescueCenter =
          centerOf(platforms[rescueTarget]);
        const currentCenter =
          teacher.x + teacher.w / 2;
        const direction =
          Math.sign(rescueCenter - currentCenter) || 1;

        teacher.targetPlatform = rescueTarget;
        teacher.targetFloorSection = -1;
        teacher.targetAction = "jump";
        teacher.committedJumpTarget = rescueTarget;
        teacher.predictedStudentCenter = rescueCenter;

        /*
         * Launch NOW instead of waiting for the stale takeoff state that
         * caused the freeze. #4's 1000 jump and normal airborne steering
         * then carry it toward the chosen reachable platform.
         */
        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy = -teacher.jump;
        teacher.vx =
          direction *
          Math.min(
            teacher.speed,
            Math.max(180, teacher.speed * 0.72)
          );

        teacher.grounded = false;
        teacher.jumpCooldown = 0.7;
        teacher.teacher4HardStallTimer = 0;
        teacher.activeMovementStillTimer = 0;
        teacher.decisionTimer = 0;
      } else {
        /*
         * Absolute fallback: walk off the current platform and rebuild the
         * route from a lower landing rather than remaining frozen.
         */
        teacher.targetPlatform = 0;
        teacher.targetFloorSection = getStudentFloorSection();
        teacher.targetAction = "floor";
        teacher.committedJumpTarget = -1;
        teacher.teacher4HardStallTimer = 0;
        teacher.decisionTimer = 0;
      }
    }
  }

  if (Math.abs(horizontalDifference) > 7) {

    teacher.vx +=
      Math.sign(horizontalDifference) *
      1000 *
      dt;

  } else {

    teacher.vx *= Math.pow(0.05, dt);

  }

  teacher.vx = Math.max(
    -teacher.speed,
    Math.min(teacher.speed, teacher.vx)
  );

  /*
   * Only upward routes use normal pathfinding jumps. A lower target is
   * reached by walking off the platform, not by jumping and landing back on it.
   */
  if (
    teacher.grounded &&
    dodgerCenter === null &&
    teacher.targetAction === "jump" &&
    teacher.targetPlatform > 0 &&
    teacher.jumpCooldown <= 0 &&
    (
      reachableByJump(teacher.platform, teacher.targetPlatform) ||
      isChaosFinalJump(teacher.platform, teacher.targetPlatform) ||
      (
        (
          (teacher.teacherNumber || 1) === 4 ||
          (teacher.teacherNumber || 1) === 5
        ) &&
        currentMapKey === "chaos" &&
        teacher.platform >= 0 &&
        teacher.platform < platforms.length &&
        platforms[teacher.platform].level === 0 &&
        teacher.targetPlatform >= 0 &&
        teacher.targetPlatform < platforms.length &&
        platforms[teacher.targetPlatform].level === 1
      )
    ) &&
    (
      currentMapKey !== "zigzag" ||
      platforms[teacher.targetPlatform].level ===
        platforms[teacher.platform].level + 1
    )
  ) {

    const launchCenter =
      jumpTakeoffCenter(
        teacher.platform,
        teacher.targetPlatform
      );

    const currentTeacherCenter =
      teacher.x + teacher.w / 2;

    /*
     * Do not jump until the teacher has actually moved into the
     * takeoff zone.  This is the key fix for the long upper CHAOS
     * routes.
     */
    const strictTeacherTargetIsBelow =
      teacher.strictNoShortcuts &&
      teacher.platform >= 0 &&
      teacher.targetPlatform >= 0 &&
      teacher.platform < platforms.length &&
      teacher.targetPlatform < platforms.length &&
      platforms[teacher.targetPlatform].y > platforms[teacher.platform].y;

    if (
      !teacher.floorOnlyInterceptor &&
      !strictTeacherTargetIsBelow &&
      Math.abs(currentTeacherCenter - launchCenter) <=
        (
          ((teacher.teacherNumber || 1) === 4 ||
           (teacher.teacherNumber || 1) === 5)
            ? 24
            : 14
        )
    ) {

      const chaosFinalJump =
        isChaosFinalJump(
          teacher.platform,
          teacher.targetPlatform
        );

      if (chaosFinalJump) {

        const targetCenter =
          centerOf(platforms[10]);

        const direction =
          Math.sign(
            targetCenter -
            currentTeacherCenter
          ) || 1;

        /*
         * This boost applies ONLY to Chaos platform 9 -> 10.
         * It does not change movement or jumps on the other maps.
         */
        teacher.vx =
          direction *
          Math.max(
            teacher.speed * 1.15,
            360
          );

        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy =
          -Math.max(
            teacher.jump,
            700
          );

      } else {

        if (!(teacher.pixelBeamJumpLockRemaining > 0 && survivalModeActive())) teacher.vy = -teacher.jump;

      }

      // Lock this exact destination for the entire jump/recovery.
      /*
       * Final Teacher #3 launch guard: never commit a target more than one
       * elevation above the platform its body is physically standing on.
       */
      if (teacher.strictNoShortcuts) {
        enforceTeacher4NextPlatform(teacher);
      }

      teacher.committedJumpTarget = teacher.targetPlatform;
      teacher.grounded = false;
      teacher.jumpCooldown =
        (teacher.teacherNumber || 1) === 4 ? 0.7 : 0.7;

    }

  }

  teacher.jumpCooldown -= dt;

  if (teacher.jumpCooldown < 0)
    teacher.jumpCooldown = 0;

  teacher.vy += survivalGravity() * dt * ((teacher.deckGravityUntil||0)>gameplayNow()/1000 ? 2 : 1);

  const oldBottom = teacher.y + teacher.h;

  if ((teacher.fanKnockbackTimer || 0) > 0) {
    teacher.vx = teacher.fanKnockbackVX || 0;
    teacher.fanKnockbackVX *= Math.exp(-7 * dt);
    teacher.fanKnockbackTimer = Math.max(0,teacher.fanKnockbackTimer - dt);
    if (teacher.fanKnockbackTimer === 0) {
      teacher.fanKnockbackVX = 0;
      teacher.decisionTimer = 0;
    }
  }
  teacher.x += teacher.vx * dt;
  trySurvivalEdgeWrap(teacher, dt);

  /*
   * Keep Teacher #5 inside the horizontal playfield. This matters after
   * emergency floor recovery and prevents it from walking around the end
   * of the bottom floor.
   */
  if ((teacher.teacherNumber || 1) === 5) {
    if (teacher.x < 0) {
      teacher.x = 0;
      if (teacher.vx < 0) teacher.vx = 0;
    }

    if (teacher.x + teacher.w > canvas.width) {
      teacher.x = canvas.width - teacher.w;
      if (teacher.vx > 0) teacher.vx = 0;
    }
  }
  teacher.y += teacher.vy * dt;
  // Polarious recoil is an actual damped movement, not a position jump.
  if(survivalModeActive()&&(teacher.polariousRecoilTime||0)>0){
    teacher.x+=teacher.polariousRecoilVX*dt;
    teacher.y+=teacher.polariousRecoilVY*dt;
    const damping=Math.exp(-5.98*dt);
    teacher.polariousRecoilVX*=damping;
    teacher.polariousRecoilVY*=damping;
    teacher.polariousRecoilTime=Math.max(0,teacher.polariousRecoilTime-dt);
    teacher.x=Math.max(0,Math.min(W-teacher.w,teacher.x));
    teacher.y=Math.max(0,Math.min(H-teacher.h,teacher.y));
  }
  if(teacher.polariousPhaseTime>0)teacher.polariousPhaseTime=Math.max(0,teacher.polariousPhaseTime-dt);

  // Survival floor failsafe: gravity effects or knockback can leave a teacher
  // a few pixels below the floor top. Normal one-way collision then misses it
  // forever because the feet have already crossed the surface.
  if (survivalModeActive() && !(teacher.polariousPhaseTime>0) && platforms[0] && teacher.vy >= 0) {
    const floor=platforms[0];
    const feet=teacher.y+teacher.h;
    if (teacher.x+teacher.w>floor.x && teacher.x<floor.x+floor.w &&
        feet>floor.y && feet<floor.y+Math.max(100,teacher.h*2)) {
      teacher.y=floor.y-teacher.h;
      teacher.vy=0;
      teacher.grounded=true;
      teacher.physicalPlatform=0;
      teacher.platform=0;
    }
  }

  if (teacher.x < -20) {
    teacher.x = -20;
    teacher.vx = 0;
  }

  if (teacher.x + teacher.w > W + 20) {
    teacher.x = W + 20 - teacher.w;
    teacher.vx = 0;
  }

  teacher.grounded = false;

  /* Land on the highest platform crossed while falling. */
  if (teacher.vy >= 0) {

    let bestPlatform = -1;
    let bestY = Infinity;
    const newBottom = teacher.y + teacher.h;

    /*
     * EVERY platform is physically solid.
     *
     * The pathfinder may prefer one particular target platform, but it
     * must never disable collision with the other platforms. The old
     * "locked target" rule caused the teacher to fall straight through
     * perfectly valid platforms on every map.
     *
     * When several platform tops are crossed in a single frame, land on
     * the highest one first. This matches normal platform collision.
     */
    const teacher5StrictPatrolBand =
      getTeacher5StrictPatrolBand(teacher);

    for (let i = 0; i < platforms.length; i++) {

      // Teacher #2 belongs permanently to the bottom floor.
      if (teacher.floorOnlyInterceptor && i !== 0)
        continue;

      /*
       * TEACHER #5 STRICT 4/5/6 LANDINGS:
       * Once the middle-high patrol has activated, outside platforms must
       * not intercept #5's jump/drop while the student is not close.
       */
      if (teacher5StrictPatrolBand) {
        const level = platforms[i].level;

        /*
         * TEACHER #5 FLOOR SAFETY:
         * The bottom floor is NEVER ghosted. Even while #5 has an exact
         * patrol destination locked, platform 0 must catch a missed jump.
         */
        const isSafetyFloor =
          i === 0 || level === 0;

        const insidePatrolBand =
          level === teacher5StrictPatrolBand.high ||
          level === teacher5StrictPatrolBand.mid ||
          level === teacher5StrictPatrolBand.low;

        if (!insidePatrolBand && !isSafetyFloor)
          continue;

        /*
         * Exact-target locking applies only to elevated patrol platforms.
         * The safety floor is always allowed to catch #5.
         */
        if (
          !isSafetyFloor &&
          teacher.middleHighPatrolTarget >= 0 &&
          teacher.middleHighPatrolTarget < platforms.length &&
          i !== teacher.middleHighPatrolTarget
        ) {
          continue;
        }
      }

      const p = platforms[i];

      const horizontalOverlap =
        teacher.x + teacher.w > p.x &&
        teacher.x < p.x + p.w;

      /*
       * A route step completes ONLY on a real top landing:
       * - the teacher must be falling/downward,
       * - its feet must cross the platform's top this frame,
       * - and its body must overlap the platform horizontally.
       *
       * Touching a side or the underside does NOT count as reaching it.
       */
      const crossedPlatformTop =
        teacher.vy >= 0 &&
        oldBottom <= p.y &&
        newBottom >= p.y;

      if (
        crossedPlatformTop &&
        horizontalOverlap
      ) {

        if (p.y < bestY) {
          bestY = p.y;
          bestPlatform = i;
        }

      }

    }

    if (bestPlatform >= 0) {

      const p = platforms[bestPlatform];

      teacher.y = p.y - teacher.h;
      teacher.vy = 0;
      teacher.grounded = true;

      /*
       * Teacher #3 may physically stand on an accidental platform, but its
       * route platform remains the last legitimate route platform until the
       * exact committed target is reached. Other teachers adopt every landing.
       */
      const teacher4AccidentalLanding =
        teacher.strictNoShortcuts &&
        teacher.committedJumpTarget >= 0 &&
        bestPlatform !== teacher.committedJumpTarget;

      // Always remember the platform the body is physically standing on.
      teacher.physicalPlatform = bestPlatform;

      if (!teacher4AccidentalLanding) {
        teacher.platform = bestPlatform;

        /*
         * Teacher #5 safety-floor recovery.
         */
        if (
          (teacher.teacherNumber || 1) === 5 &&
          bestPlatform === 0
        ) {
          teacher.middleHighPatrolTarget = -1;
          teacher.committedJumpTarget = -1;
          teacher.decisionTimer = 0;
        }
      }

      /*
       * SHORTCUT LANDINGS:
       * Teachers #1-#3 may accept any real platform they land on, allowing
       * stronger jump heights to create shortcuts.
       *
       * Teacher #3 is different: once it launches toward the next elevation,
       * an unintended landing does NOT become route progress. It remains
       * locked onto the intended platform until that exact platform is reached.
       */
      const strictWrongLanding =
        teacher.strictNoShortcuts &&
        teacher.committedJumpTarget >= 0 &&
        teacher.committedJumpTarget < platforms.length &&
        bestPlatform !== teacher.committedJumpTarget;

      if (strictWrongLanding) {
        /*
         * TRUE NO-SHORTCUT RULE FOR TEACHER #4:
         * The accidental platform is physically solid, so #4 may stand on it,
         * but it NEVER becomes route progress. Keep the exact originally
         * selected next-elevation platform locked.
         *
         * From this accidental landing, #4 will move/jump/drop as needed to
         * reach that exact locked platform. Only that platform clears the lock.
         */
        teacher.targetPlatform = teacher.committedJumpTarget;
        teacher.targetFloorSection = -1;
        teacher.decisionTimer = 0;

        const lockedY = platforms[teacher.committedJumpTarget].y;
        const landedY = platforms[bestPlatform].y;

        if (lockedY < landedY) {
          teacher.targetAction = "jump";
        } else if (lockedY > landedY) {
          /*
           * #4 landed farther ahead/higher in the route while its locked
           * platform is below. Keep the locked platform as the destination,
           * but use the accidental platform as the PHYSICAL launch/drop point.
           */
          teacher.targetAction = "strictDropToLocked";
        } else {
          // Same elevation but wrong platform: keep pursuing it horizontally.
          teacher.targetAction = "jump";
        }
      } else {
        // Exact committed platform reached, or a normal non-strict landing.
        teacher.committedJumpTarget = -1;
        teacher.targetPlatform = bestPlatform;
        teacher.targetAction = "chase";
        teacher.targetFloorSection = -1;
        teacher.decisionTimer = 0;
      }

    }

  }

  /* Safety reset if the teacher somehow falls below the map. */
  if (teacher.y > H + 150) {

    teacher.x = Math.max(
      0,
      Math.min(W - teacher.w, student.x + 150)
    );

    teacher.y = platforms[0].y - teacher.h;
    teacher.vx = 0;
    teacher.vy = 0;
    teacher.grounded = true;
    teacher.platform = 0;
    teacher.physicalPlatform = 0;
    teacher.targetPlatform = 0;
    teacher.targetFloorSection = getStudentFloorSection();
    teacher.targetAction = "floor";
    teacher.committedJumpTarget = -1;

  }

}


/* ============================================================
   BOSS FIGHT — four giant teachers, one dedicated flat arena.
   Uses the original Survival weapons and collision/damage engine.
============================================================ */
// Boss Fight movement speeds only. Frost Principal and Headmaster Eclipse
// move twice as fast as in the preceding version. Classic/Survival are unchanged.
const BOSS_TYPES = {
  volt:    {name:'PROFESSOR VOLT',      hp:1000, color:'#f6c84b', accent:'#fff5a2', speed:135, shotEvery:1.8},
  frost:   {name:'FROST PRINCIPAL',    hp:2325, color:'#76dafa', accent:'#e2ffff', speed:155, shotEvery:2.15},
  titan:   {name:'DETENTION TITAN',    hp:3150, color:'#ff745b', accent:'#ffcb79', speed:102.5, shotEvery:2.65},
  eclipse: {name:'HEADMASTER ECLIPSE', hp:3750, color:'#c995ff', accent:'#ffe0ff', speed:150, shotEvery:1.65}
};
let selectedBossType = 'volt';
// Lightweight boss-only minions: three bosses summon small, fragile helpers.
// The helpers use the regular Survival weapon hitboxes, but never inherit
// boss shields or damage windows. Titan remains a solo boss encounter.
const BOSS_HELPER_TYPES = {
  volt: {name:'ARC APPRENTICE', hp:85, speed:70, interval:19, color:'#ffe16d', attack:'electric'},
  frost: {name:'SNOW SCOUT', hp:100, speed:64, interval:17, color:'#91eeff', attack:'frost'},
  eclipse: {name:'SHADOW AIDE', hp:95, speed:78, interval:21, color:'#d4a0ff', attack:'eclipse'}
};
const BOSS_HELPER_MAX_ACTIVE = 2;
// Headmaster Eclipse: in Enraged and Merciless phases, offensive status
// effects (weapon jam, slow, jump lock, and the player-vanishing veil)
// become a short full stun instead. Normal phase keeps its original effects.
function bossEclipseStunSeconds() {
  if (selectedBossType !== 'eclipse') return 0;
  const main = teachers.find(t => t.bossType === 'eclipse' && t.hp > 0);
  return main && main.bossPhase >= 2 ? (main.bossPhase >= 3 ? 1.6 : 1.15) : 0;
}

let bossHelperSpawnTimer = 12;
function bossHelpersPaused() {
  const main = teachers.find(t => t.bossType && t.hp > 0);
  return !main || main.bossWindowState === 'attack';
}

// A boss stays shielded until it has used every available special attack
// once in its current stage. Then it is vulnerable for two seconds for Volt, three for other bosses.
// The rotation count refreshes when the shield returns in the new stage.
// Professor Volt: four attacks unlock only when enraged; Capacitor Bolts are available in both phases.
// The numeric IDs match his attack switch in bossReleaseAttack.
const BOSS_VOLT_NORMAL_ATTACKS = [0, 1, 2, 3, 5, 6, 7];
const BOSS_VOLT_ENRAGED_ATTACKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
function bossAttackVarietyCount(boss) {
  const phase = boss.bossPhase || 1;
  switch (boss.bossType) {
    case 'volt': return (phase >= 2 ? BOSS_VOLT_ENRAGED_ATTACKS : BOSS_VOLT_NORMAL_ATTACKS).length;
    case 'frost': return phase >= 2 ? 5 : 3;
    case 'titan': return phase >= 2 ? 7 : 4;
    case 'eclipse': return phase >= 3 ? 9 : phase >= 2 ? 7 : 3;
    default: return 3;
  }
}
function bossAttacksPerDamageWindow(boss) {
  return bossAttackVarietyCount(boss);
}
const BOSS_ATTACK_WINDOW_SECONDS = 3.0;
function bossDamageWindowSeconds(boss) {
  return boss && boss.bossType === 'volt' ? 2.0 : BOSS_ATTACK_WINDOW_SECONDS;
}
// Volt has a 50% max-HP damage cap per vulnerability window; all other bosses have 25%.
function bossDamageCapFraction(boss) {
  return boss && boss.bossType === 'volt' ? 0.50 : 0.25;
}
function bossCanTakeDamage(target) {
  return !target || !target.bossType || !bossModeActive() ||
    (bossFightStarted && target.bossWindowState === 'attack');
}
// When the shield drops, cancel all pending boss attacks and their lingering
// hazards. The entire vulnerability window is movement-only, not just a pause
// in selecting the next attack. Both players get a genuine safe opening.
function bossBeginDamageWindow(boss) {
  boss.bossWindowState = 'attack';
  // A fresh vulnerability window resets the boss-specific max-HP damage budget.
  boss.bossWindowDamageDealt = 0;
  boss.bossDamageWindowPending = false;
  boss.bossWindowRemaining = bossDamageWindowSeconds(boss);
  boss.bossWindup = 0;
  boss.bossTeleportTimer = 0;
  boss.bossDashPrep = 0;
  boss.bossDashTime = 0;
  boss.bossJumpTime = 0;
  boss.bossJumpKind = '';
  boss.bossFrostHopCooldown = 0;
  boss.bossEvadeTimer = 0;
  boss.bossEvadeDirection = 0;
  boss.bossEvadeHopTime = 0;
  boss.bossEvadeHopTotal = 0;
  boss.bossEvadeHopHeight = 0;
  boss.bossEvadeHopCooldown = 0;
  boss.vx = 0;
  // During vulnerability the boss dodges horizontally without jumping.
  boss.bossAttackLabel = 'SHIELD DOWN — CATCH THE BOSS!';
  boss.bossAttackLabelTimer = bossDamageWindowSeconds(boss);
  bossAttackProjectiles.length = 0;
  bossGroundWaves.length = 0;
  bossLightningStrikes.length = 0;
  bossEclipsePulses.length = 0;
  bossDashFields.length = 0;
  bossTitanFireballs.length = 0;
  bossTitanLava.length = 0;
  bossTitanFlood = null;
  bossIcePatches.length = 0;
  bossWarningBursts.length = 0;
}
function advanceBossCombatWindow(boss, dt) {
  if (boss.bossWindowState !== 'attack') return;
  boss.bossWindowRemaining = Math.max(0, boss.bossWindowRemaining - dt);
  if (boss.bossWindowRemaining <= 1e-6) {
    boss.bossWindowRemaining = 0;
    boss.bossWindowState = 'guard';
    boss.bossGuardAttacksRemaining = bossAttacksPerDamageWindow(boss);
    if (boss.bossType === 'volt') boss.bossVoltAttackIndex = 0;
    boss.bossAttackTimer = Math.max(boss.bossAttackTimer, .7);
    boss.bossEvadeTimer = 0;
    boss.bossEvadeHopTime = 0;
    boss.bossEvadeHopCooldown = 0;
  }
}
// Evasion is exclusively a vulnerability-phase movement style: no projectiles,
// dashes that hurt the player, slams, or contact damage. Bosses run away,
// unpredictably change direction and repeatedly jump to dodge the student.
function bossEvasionVelocity(boss, target, def, dt) {
  const targetCenter = target.x + target.w/2;
  const bossCenter = boss.x + boss.w/2;
  const gap = targetCenter - bossCenter;
  const edgeLeft = 12, edgeRight = W - boss.w - 12;
  boss.bossEvadeTimer = Math.max(0, (boss.bossEvadeTimer||0) - dt);
  const direction = boss.bossEvadeDirection || (gap >= 0 ? -1 : 1);
  const blocked = direction < 0 ? boss.x <= edgeLeft+8 : boss.x >= edgeRight-8;
  if (boss.bossEvadeTimer <= 0 || blocked) {
    let away = gap >= 0 ? -1 : 1;
    if ((away < 0 && boss.x <= edgeLeft+18) ||
        (away > 0 && boss.x >= edgeRight-18)) away *= -1;
    boss.bossEvadeDirection = away;
    boss.bossEvadeTimer = .5 + Math.random()*.25;
  }
  const speed = def.speed * (boss.bossPhase>=2 ? 1.85 : 1.65);
  return boss.bossEvadeDirection * speed * (Math.abs(gap)<170 ? 1.17 : 1);
}
let bossFightStarted = false;
let bossSlowRemaining = 0;
let bossJumpLockP1 = 0; // Volt/Eclipse shots temporarily disable jumping, not movement.
let bossIcePatches = []; // Frost snowflake impacts leave slippery ground.
function bossJumpLocked(id) {
  return bossModeActive() && (id===2 ? (playerTwo.bossJumpLockRemaining||0) : bossJumpLockP1)>0;
}
function bossApplyJumpLock(id,seconds) {
  seconds *= getBossStatusDurationMultiplier();
  if (id===2) playerTwo.bossJumpLockRemaining=Math.max(playerTwo.bossJumpLockRemaining||0,seconds);
  else bossJumpLockP1=Math.max(bossJumpLockP1,seconds);
}
function bossIceUnder(p) {
  if(!bossModeActive() || !p.grounded || !platforms[0])return false;
  return bossIcePatches.some(ice=>ice.life>0 &&
    Math.abs(p.x+p.w/2-ice.x)<ice.r+p.w*.3 &&
    Math.abs(p.y+p.h-platforms[0].y)<20);
}
function bossMakeIce(x) {
  if(!platforms[0])return;
  bossIcePatches.push({x:Math.max(0,Math.min(W,x)),r:72,
    life:5.7*getBossStatusDurationMultiplier()});
  if(bossIcePatches.length>18)bossIcePatches.shift();
}
let bossAttackProjectiles = [];
let bossGroundWaves = [];
let bossWarningBursts = [];
// Lightweight, purely visual combat effects shared by all four boss themes.
// Never influence damage, collision, hitboxes or gameplay timing.
let bossVisualFX = [];
// Animated floor fractures are purely visual; they do not change hitboxes.
let bossLandingCracks = [];
function bossSpawnLandingCracks(boss,kind) {
  if (!platforms[0]) return;
  const x=boss.x+boss.w/2, y=platforms[0].y-2;
  const tint=kind==='frost'?'#b8f6ff':kind==='shadow'?'#d1a1ff':'#ffb066';
  const lines=[];
  for(const side of [-1,1]) for(let j=0;j<5;j++) {
    const distance=40+j*34+Math.random()*13;
    const start=distance-29;
    lines.push({side,start,distance,zig:(Math.random()-.5)*15,
      branch:Math.random()>.35});
  }
  bossLandingCracks.push({x,y,kind,tint,life:1.45,maxLife:1.45,lines});
  if(bossLandingCracks.length>12)bossLandingCracks.shift();
}
function drawBossLandingCracks() {
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  for(const c of bossLandingCracks) {
    const progress=1-c.life/c.maxLife;
    const reach=Math.min(1,progress*3.1);
    const alpha=Math.min(1,progress*9)*Math.min(1,c.life/.7);
    ctx.globalAlpha=alpha*.9;
    ctx.strokeStyle=c.tint;ctx.shadowColor=c.tint;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12);
    ctx.lineWidth=3.2;
    for(const f of c.lines) {
      if(f.start>190*reach)continue;
      const from=f.start, to=Math.min(f.distance,190*reach);
      if(to<=from)continue;
      const mid=(from+to)*.5;
      ctx.beginPath();ctx.moveTo(c.x+f.side*from,c.y);
      ctx.lineTo(c.x+f.side*mid,c.y-5-f.zig*.3);
      ctx.lineTo(c.x+f.side*to,c.y+f.zig*.35);ctx.stroke();
      if(f.branch && to>f.distance*.85) {
        ctx.lineWidth=1.7;ctx.beginPath();
        ctx.moveTo(c.x+f.side*mid,c.y-5-f.zig*.3);
        ctx.lineTo(c.x+f.side*(mid+14),c.y-15-Math.abs(f.zig)*.45);
        ctx.stroke();ctx.lineWidth=3.2;
      }
    }
    ctx.globalAlpha=alpha*.18;ctx.fillStyle=c.tint;
    ctx.beginPath();ctx.ellipse(c.x,c.y,Math.max(2,175*reach),5,0,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
function bossFXBurst(x, y, kind='titan', count=12, radius=80) {
  const palette={volt:['#fff9a6','#ffc338'],frost:['#efffff','#79e8ff'],
    titan:['#ffed98','#ff5e2e'],eclipse:['#f4c8ff','#9d4af9']};
  const colors=palette[kind]||palette.titan;
  const num=Math.min(24,Math.max(1,count));
  for(let i=0;i<num;i++) {
    const a=Math.PI*2*(i/num)+(Math.random()-.5)*.18;
    const v=(.55+Math.random()*.65)*radius;
    const life=.38+Math.random()*.36;
    bossVisualFX.push({type:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-25,
      life,maxLife:life,size:2+Math.random()*3,color:colors[i%2]});
  }
  bossVisualFX.push({type:'ring',x,y,life:.50,maxLife:.50,
    radius:10,maxRadius:radius*.92,color:colors[0]});
  if(bossVisualFX.length>230)bossVisualFX.splice(0,bossVisualFX.length-230);
}
function updateBossVisualFX(dt) {
  for(let i=bossLandingCracks.length-1;i>=0;i--){
    bossLandingCracks[i].life-=dt;
    if(bossLandingCracks[i].life<=0)bossLandingCracks.splice(i,1);
  }
  for(let i=bossVisualFX.length-1;i>=0;i--) {
    const fx=bossVisualFX[i];fx.life-=dt;
    if(fx.life<=0){bossVisualFX.splice(i,1);continue;}
    if(fx.type==='spark'){
      fx.x+=fx.vx*dt;fx.y+=fx.vy*dt;
      fx.vy+=95*dt;fx.vx*=Math.max(0,1-dt*1.2);
    }
  }
}
function drawBossVisualFX() {
  ctx.save();ctx.lineCap='round';
  for(const fx of bossVisualFX){
    const alpha=Math.max(0,Math.min(1,fx.life/fx.maxLife));
    ctx.globalAlpha=alpha*.9;ctx.strokeStyle=fx.color;ctx.fillStyle=fx.color;
    ctx.shadowColor=fx.color;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (9);
    if(fx.type==='ring'){
      const r=fx.radius+(fx.maxRadius-fx.radius)*(1-alpha);
      ctx.lineWidth=2+alpha*4;ctx.beginPath();ctx.arc(fx.x,fx.y,Math.max(0,r),0,Math.PI*2);ctx.stroke();
    } else {
      ctx.beginPath();ctx.arc(fx.x,fx.y,fx.size*alpha+.3,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}
let bossAttackCounter = 0;
let bossLightningStrikes = [];
let bossEclipsePulses = [];
let bossFreezeP1 = 0;
// Merciless Eclipse can conceal a living player briefly. These timers change
// only the appearance, not collisions, aiming, damage, or weapon controls.
let bossPlayerVanishP1 = 0;
function bossPlayerInvisible(id) {
  return bossModeActive() && selectedBossType === 'eclipse' &&
    (id === 2 ? (playerTwo.bossVanishRemaining || 0) : bossPlayerVanishP1) > 0;
}
// Boss-exclusive mechanics: Eclipse weapon jamming and persistent elemental tracks.
let bossSilenceP1 = 0;
// Titan's normal-phase Seismic Slam disables dashing for ten seconds on impact.
let bossDashLockP1 = 0;
function bossPlayerDashLocked(id) {
  return bossModeActive() && (id === 2 ? (playerTwo.bossDashLockRemaining || 0) : bossDashLockP1) > 0;
}
function bossApplyDashLock(id, seconds) {
  seconds *= getBossStatusDurationMultiplier();
  if (id === 2) {
    playerTwo.bossDashLockRemaining = Math.max(playerTwo.bossDashLockRemaining || 0, seconds);
    playerTwo.dashDuration = 0;
  } else {
    bossDashLockP1 = Math.max(bossDashLockP1, seconds);
    student.dashDuration = 0;
    dashRequested = false;
  }
}
let bossDashFields = [];
// Detention Titan's enraged-only volcanic volley: falling fireballs leave
// temporary, jumpable lava patches instead of turning the entire floor lethal.
let bossTitanFireballs = [];
let bossTitanLava = [];
// Titan's third enraged attack: telegraphed near-arena-wide lava flood
// with reachable safe islands. Null when no flood is active.
let bossTitanFlood = null;
let bossFieldHitCooldownP1 = 0;
// Independent damage-over-time timer: five 2-HP ticks per second for Titan's
// fire trail, regardless of how many individual fire footprints overlap.
let bossFireTrailTickP1 = 0;
function bossPlayerSilenced(id) {
  return bossModeActive() && (id === 2 ? (playerTwo.bossSilenceRemaining||0) : bossSilenceP1) > 0;
}
function bossApplySilence(id, seconds) {
  seconds *= getBossStatusDurationMultiplier();
  if (id === 2) playerTwo.bossSilenceRemaining = Math.max(playerTwo.bossSilenceRemaining||0,seconds);
  else bossSilenceP1 = Math.max(bossSilenceP1,seconds);
}
function bossFrozen(id) {
  return bossModeActive() && (id === 2 ? (playerTwo.bossFreezeRemaining||0) : bossFreezeP1) > 0;
}
function bossCurrentShooterFrozen() {
  const id = survivalP2Context ? 2 : 1;
  // Silence blocks firing without locking movement, unlike freeze.
  return bossFrozen(id) || bossPlayerSilenced(id);
}
function bossApplyFreeze(id, seconds) {
  seconds *= getBossStatusDurationMultiplier();
  if (id === 2) {
    playerTwo.bossFreezeRemaining = Math.max(playerTwo.bossFreezeRemaining||0, seconds);
    playerTwo.vx = 0;
    playerTwo.dashDuration = 0;
  } else {
    bossFreezeP1 = Math.max(bossFreezeP1, seconds);
    student.vx = 0;
    student.dashDuration = 0;
    dashRequested = false;
  }
}
// Arena-wide landing impacts hit anyone standing on ANY platform, not just
// the bottom floor. A genuine midair jump avoids both damage and the stun.
// Damage uses normal boss hit i-frames; status durations still scale with difficulty.
function bossSeismicLandingStun() {
  if(!bossModeActive() || !platforms[0])return;
  for(const {id,p} of bossLivingPlayers()) {
    if(p.health>0 && p.grounded)
      bossDamagePlayer(14,0,id,1.5);
  }
  survivalChestNotice='SEISMIC SLAM — JUMP TO AVOID DAMAGE & STUN!';
  survivalChestNoticeTimer=1.6;
}
function bossFrostLandingStun() {
  if (!bossModeActive() || !platforms[0]) return;
  for (const {id,p} of bossLivingPlayers()) {
    if (p.health>0 && p.grounded)
      bossDamagePlayer(9,0,id,selectedBossType === 'eclipse' ? 2.0 : 2.3);
  }
  survivalChestNotice = selectedBossType === 'eclipse'
    ? 'ECLIPSE FROST JUMP — JUMP TO AVOID DAMAGE & FREEZE!'
    : 'FROST JUMP — JUMP TO AVOID DAMAGE & FREEZE!';
  survivalChestNoticeTimer = 1.7;
}

// Boss-only healing pickups: one new crate every 20 seconds, +50 HP on touch.
const BOSS_HEALTH_CRATE_INTERVAL = 20;
// Boss Fight crates restore the collector to full HP (no overheal).
let bossHealthCrateCountdown = BOSS_HEALTH_CRATE_INTERVAL;
let bossHealthCrates = [];
function spawnBossHealthCrate() {
  if (bossHealthCrates.length >= MAX_ACTIVE_SUPPLY_CRATES) return;
  const size = 34;
  const floor = platforms[0];
  if (!floor) return;
  const minX = Math.max(25, floor.x + 36);
  const maxX = Math.min(W - size - 25, floor.x + floor.w - size - 36);
  if (maxX < minX) return;
  for (let attempt = 0; attempt < 100; attempt++) {
    const x = minX + Math.random() * (maxX - minX);
    const y = floor.y - size;
    if (!healthCratePositionClear(x, y, size, size)) continue;
    if (bossHealthCrates.some(c => Math.abs(c.x-x) < size+12)) continue;
    bossHealthCrates.push({x,y,w:size,h:size,age:0,dropAge:-SUPPLY_DROP_WARNING});
    return;
  }
}
function updateBossHealthCrates(dt) {
  if (!bossFightStarted || !running) return;
  bossHealthCrateCountdown -= dt;
  while (bossHealthCrateCountdown <= 0) {
    bossHealthCrateCountdown += BOSS_HEALTH_CRATE_INTERVAL;
    spawnBossHealthCrate();
  }
  for (let i = bossHealthCrates.length - 1; i >= 0; i--) {
    const crate = bossHealthCrates[i];
    crate.age += dt;
    crate.dropAge += dt;
    if (!supplyDropLanded(crate)) continue;
    const recipients = coopActive()
      ? [{p:student,alive:p1RespawnTimer<=0},
         {p:playerTwo,alive:playerTwo.respawnTimer<=0}]
      : [{p:student,alive:true}];
    for (const {p,alive} of recipients) {
      if (!alive || p.health<=0 || p.health>=SURVIVAL_MAX_HEALTH) continue;
      const touching = p.x < crate.x + crate.w && p.x + p.w > crate.x &&
        p.y < crate.y + crate.h && p.y + p.h > crate.y;
      if (!touching) continue;
      const healed = SURVIVAL_MAX_HEALTH - p.health;
      p.health = SURVIVAL_MAX_HEALTH;
      bossHealthCrates.splice(i, 1);
      survivalChestNotice = 'FULL HP — BOSS SUPPLY CRATE!';
      survivalChestNoticeTimer = 1.6;
      playSynthSound('zap', .16);
      updateSurvivalHud();
      break;
    }
  }
}
function drawBossHealthCrates() {
  if (!bossModeActive() || !bossFightStarted) return;
  ctx.save();
  for (const crate of bossHealthCrates) {
    drawSupplyDropArrival(crate, '#a3ffad');
    if (crate.dropAge < 0) continue;
    drawSupplyFallingCrate(crate, '#a8ffc0');
    ctx.save();
    ctx.translate(0, supplyDropDrawY(crate) - crate.y);
    const {x,y,w,h} = crate;
    const pulse = .65 + .35 * Math.sin(crate.age * 4);
    ctx.shadowColor = '#6dffb2';
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (10 + pulse * 10);
    ctx.fillStyle = '#164f43';
    ctx.fillRect(x,y,w,h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#8cffbd';
    ctx.strokeRect(x+1.5,y+1.5,w-3,h-3);
    ctx.fillStyle = '#f2fff6';
    ctx.fillRect(x+w/2-4,y+7,8,h-14);
    ctx.fillRect(x+7,y+h/2-4,w-14,8);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#c3ffdc';
    ctx.fillText('FULL HP',x+w/2,y-4);
    ctx.restore();
  }
  ctx.restore();
}
function beginBossFight() {
  const def = BOSS_TYPES[selectedBossType] || BOSS_TYPES.volt;
  bossFightStarted = true;
  bossSlowRemaining = 0;
  playerTwo.bossSlowRemaining = 0;
  bossJumpLockP1 = 0;
  playerTwo.bossJumpLockRemaining = 0;
  bossIcePatches.length = 0;
  bossFreezeP1 = 0;
  playerTwo.bossFreezeRemaining = 0;
  bossPlayerVanishP1 = 0;
  playerTwo.bossVanishRemaining = 0;
  bossSilenceP1 = 0;
  playerTwo.bossSilenceRemaining = 0;
  bossDashLockP1 = 0;
  playerTwo.bossDashLockRemaining = 0;
  bossDashFields.length = 0;
  bossTitanFireballs.length = 0;
  bossTitanLava.length = 0;
  bossTitanFlood = null;
  bossFieldHitCooldownP1 = 0;
  playerTwo.bossFieldHitCooldown = 0;
  bossFireTrailTickP1 = 0;
  playerTwo.bossFireTrailTick = 0;
  bossLightningStrikes.length = 0;
  bossEclipsePulses.length = 0;
  bossAttackProjectiles.length = 0;
  bossGroundWaves.length = 0;
  bossWarningBursts.length = 0;
  bossVisualFX.length = 0;
  bossLandingCracks.length = 0;
  bossAttackCounter = 0;
  bossHelperSpawnTimer = 11;
  bossHealthCrateCountdown = BOSS_HEALTH_CRATE_INTERVAL;
  bossHealthCrates.length = 0;
  student.x = 105;
  student.y = platforms[0].y - student.h;
  student.vx = student.vy = 0;
  student.grounded = true;
  student.platform = student.platformLastLanded = 0;
  student.facing = 1;
  if (coopActive()) {
    playerTwo.x = Math.min(W - playerTwo.w, student.x + 100);
    playerTwo.y = platforms[0].y - playerTwo.h;
    playerTwo.vx = playerTwo.vy = 0;
    playerTwo.grounded = true;
    playerTwo.platform = playerTwo.platformLastLanded = 0;
    playerTwo.facing = 1;
  }
  survivalNextSpawnAt = Infinity;
  const boss = {...expansionTeacherTemplate};
  clearTeacherClassTraits(boss);
  Object.assign(boss, {
    bossType: selectedBossType,
    bossName: def.name,
    x: W - 275, y: platforms[0].y - 165,
    w: 120, h: 165, vx: 0, vy: 0,
    hp: Math.round(def.hp * (coopActive() ? 1.5 : 1)),
    maxHp: Math.round(def.hp * (coopActive() ? 1.5 : 1)),
    speed: def.speed, normalSpeed: def.speed,
    grounded: true, platform: 0, physicalPlatform: 0, targetPlatform: 0,
    teacherNumber: 1, displayTeacherNumber: 1,
    facing: -1, bossAttackTimer: 1.7,
    bossWindowState: 'guard', bossWindowRemaining: 0,
    bossWindowDamageDealt: 0,
    bossDamageWindowPending: false, bossDamageWindowDelay: 0,
    bossGuardAttacksRemaining: bossAttacksPerDamageWindow({bossType:selectedBossType, bossPhase:1}),
    bossWindup: 0, bossWindupKind: '', bossFlash: 0,
    bossDashTime: 0, bossDashCooldown: 3.1, bossDashPrep: 0, bossDashDirection: -1, bossPhase: 1,
    bossMercilessClock: 0, bossMercilessVanishCooldown: 5.5,
    bossDashHitPlayers: [], bossDashTrailTimer: 0,
    bossJumpTime: 0, bossJumpTotal: 0, bossJumpHeight: 0, bossJumpKind: '', bossJumpTrailTimer: 0,
    bossPhaseFlash: 0, bossAttackLabel: '', bossAttackLabelTimer: 0,
    bossTeleportTimer: 0, bossTeleportTotal: 0, bossTeleportX: 0,
    bossFrostHopCooldown: 0, bossEvadeTimer: 0, bossEvadeDirection: 0,
    bossEvadeHopTime: 0, bossEvadeHopTotal: 0,
    bossEvadeHopHeight: 0, bossEvadeHopCooldown: 0,
    bossNaturalGroundPlatform: 0, bossNaturalJumpCooldown: 0,
    bossRetreatAnnounced: false, pixelBeamSlowRemaining: 0,
    tankKnockbackTimer: 0, fanKnockbackTimer: 0,
    shield: false, commander: false, sniper: false, scout: false,
    hunter: false, teleporter: false, splitter: false
  });
  teachers.length = 0;
  teachers.push(boss);
  teacher = boss;
  // Spread weapon chests across the single flat platform.
  survivalWeaponChests.length = 0;
  for (const x of [225, 450, 670]) {
    survivalWeaponChests.push({x, y:platforms[0].y-28, w:38, h:28,
      platform:0, active:true, respawn:0});
  }
  survivalChestNotice = def.name + ' — BOSS INCOMING!';
  survivalChestNoticeTimer = 2.5;
}
function bossLivingPlayers() {
  const players = [];
  if (!coopActive() || p1RespawnTimer<=0) players.push({id:1,p:student});
  if (coopActive() && playerTwo.respawnTimer<=0) players.push({id:2,p:playerTwo});
  return players;
}
function bossTarget(boss, alternate=false) {
  const living=bossLivingPlayers();
  if (!living.length) return student;
  if (living.length===1) return living[0].p;
  if (alternate) return living[bossAttackCounter%living.length].p;
  const center=boss.x+boss.w/2;
  return living.reduce((best,next)=>
    Math.abs(next.p.x+next.p.w/2-center)<Math.abs(best.p.x+best.p.w/2-center)
      ? next : best).p;
}
// Boss helpers are fragile and distinct from the main teacher. They appear
// only in Boss Fight, can be shot at any time, and fire modest special volleys.
function spawnBossHelper(boss) {
  const def=BOSS_HELPER_TYPES[boss.bossType];
  if(!def || !platforms[0])return;
  const helper={...expansionTeacherTemplate};
  clearTeacherClassTraits(helper);
  const w=37,h=49;
  const candidates=[W*.25,W*.40,W*.58,W*.75,W*.88];
  const alive=bossLivingPlayers();
  let bestX=W*.7,bestScore=-Infinity;
  for(const spot of candidates){
    const x=Math.max(12,Math.min(W-w-12,spot));
    const distanceToPlayers=alive.length?Math.min(...alive.map(({p})=>Math.abs(x-(p.x+p.w/2)))):350;
    const distanceToBoss=Math.abs(x-(boss.x+boss.w/2));
    const distanceToHelpers=Math.min(250,...teachers.filter(t=>t.bossHelper && t.hp>0).map(t=>Math.abs(x-t.x)));
    const score=Math.min(distanceToPlayers,340)+Math.min(distanceToHelpers,140)*.7
      -Math.max(0,135-distanceToBoss)*2;
    if(score>bestScore){bestScore=score;bestX=x;}
  }
  Object.assign(helper,{
    bossHelper:true, bossHelperKind:boss.bossType, bossHelperName:def.name,
    x:bestX,y:platforms[0].y-h,w,h,vx:0,vy:0,
    hp:Math.round(def.hp*(coopActive()?1.35:1)),
    maxHp:Math.round(def.hp*(coopActive()?1.35:1)),
    speed:def.speed,normalSpeed:def.speed,
    grounded:true,platform:0,physicalPlatform:0,targetPlatform:0,
    teacherNumber:0,displayTeacherNumber:0,
    facing:-1,helperShotTimer:1.5+Math.random()*.8,
    helperFlash:1.2,pixelBeamSlowRemaining:0,
    tankKnockbackTimer:0,fanKnockbackTimer:0,
    shield:false,commander:false,sniper:false,scout:false,
    hunter:false,teleporter:false,splitter:false
  });
  teachers.push(helper);
  bossFXBurst(helper.x+helper.w/2,helper.y+helper.h*.5,boss.bossType,9,50);
  survivalChestNotice=def.name+' SUMMONED!';
  survivalChestNoticeTimer=Math.max(survivalChestNoticeTimer,1.25);
}
function bossHelperVolley(helper,target){
  const kind=helper.bossHelperKind;
  const startX=helper.x+helper.w/2,startY=helper.y+helper.h*.35;
  const angle=Math.atan2(target.y+target.h*.5-startY,target.x+target.w*.5-startX);
  const offsets=kind==='frost'?[-.14,0,.14]:kind==='volt'?[-.09,.09]:[0];
  for(const offset of offsets){
    const a=angle+offset;
    const speed=kind==='volt'?305:kind==='frost'?260:285;
    bossAttackProjectiles.push({
      x:startX,y:startY,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
      r:kind==='frost'?8:7,life:3.2,trail:[],kind:kind==='volt'?'electric':kind,
      damage:kind==='frost'?4:kind==='volt'?6:7, fromBossHelper:true,
      freeze:kind==='frost'?.75:kind==='eclipse'?bossEclipseStunSeconds():0,
      slow:kind==='volt'?.9:kind==='eclipse' && !bossEclipseStunSeconds()?.7:0,
      jam:kind==='eclipse' && !bossEclipseStunSeconds()?1.1:0
    });
  }
  bossFXBurst(startX,startY,kind,4,25);
}
function updateBossHelper(helper,dt){
  if(helper.hp<=0)return;
  const def=BOSS_HELPER_TYPES[helper.bossHelperKind];
  if(!def || !platforms[0])return;
  helper.helperFlash=Math.max(0,(helper.helperFlash||0)-dt);
  helper.pixelBeamSlowRemaining=Math.max(0,(helper.pixelBeamSlowRemaining||0)-dt);
  const target=bossTarget(helper);
  const gap=(target.x+target.w/2)-(helper.x+helper.w/2);
  const paused=bossHelpersPaused();
  // During the main boss's vulnerable phase helpers also cease fire and
  // retreat, keeping the damage window free of surprise attacks.
  const direction=paused?(gap>=0?-1:1):Math.abs(gap)>225?Math.sign(gap):
    Math.abs(gap)<115?-Math.sign(gap):0;
  const slow=helper.pixelBeamSlowRemaining>0?.55:1;
  helper.x=Math.max(12,Math.min(W-helper.w-12,
    helper.x+direction*def.speed*(paused?1.3:1)*slow*dt));
  helper.y=platforms[0].y-helper.h;
  helper.vx=direction*def.speed*slow;
  helper.grounded=true;
  helper.facing=gap>=0?1:-1;
  if(paused)return;
  helper.helperShotTimer-=dt;
  if(helper.helperShotTimer<=0){
    bossHelperVolley(helper,target);
    helper.helperShotTimer=helper.bossHelperKind==='frost'?3.4:
      helper.bossHelperKind==='volt'?3.1:3.6;
  }
}
function updateBossHelperSpawns(dt){
  if(!bossFightStarted)return;
  const boss=teachers.find(t=>t.bossType && t.hp>0);
  if(!boss)return;
  const def=BOSS_HELPER_TYPES[boss.bossType];
  if(!def || boss.bossWindowState==='attack')return;
  bossHelperSpawnTimer-=dt;
  if(bossHelperSpawnTimer>0)return;
  const active=teachers.filter(t=>t.bossHelper && t.hp>0).length;
  if(active<BOSS_HELPER_MAX_ACTIVE)spawnBossHelper(boss);
  bossHelperSpawnTimer=def.interval+(Math.random()-.5)*3;
}
function drawBossHelper(helper){
  const def=BOSS_HELPER_TYPES[helper.bossHelperKind];
  if(!def)return;
  const x=helper.x,y=helper.y,w=helper.w,h=helper.h;
  ctx.save();
  ctx.shadowColor=def.color;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (helper.helperFlash>0?20:8);
  ctx.fillStyle=helper.bossHelperKind==='eclipse'?'#342248':
    helper.bossHelperKind==='frost'?'#286077':'#72592a';
  ctx.fillRect(x+5,y+19,w-10,h-19);
  ctx.fillStyle=def.color;
  ctx.fillRect(x+3,y+5,w-6,23);
  ctx.fillStyle='#192132';
  ctx.fillRect(x+7,y+12,w-14,9);
  ctx.fillStyle='#fff';
  ctx.fillRect(x+(helper.facing>0?21:10),y+14,5,4);
  ctx.shadowBlur=0;
  ctx.fillStyle=def.color;
  ctx.fillRect(x+1,y+28,5,13);ctx.fillRect(x+w-6,y+28,5,13);
  ctx.fillStyle='#192132';ctx.fillRect(x+8,y+h-7,7,7);ctx.fillRect(x+w-15,y+h-7,7,7);
  ctx.fillStyle='#1a1525';ctx.fillRect(x-4,y-14,w+8,6);
  ctx.fillStyle=def.color;ctx.fillRect(x-3,y-13,(w+6)*Math.max(0,helper.hp/helper.maxHp),4);
  ctx.textAlign='center';ctx.textBaseline='bottom';ctx.font='bold 10px monospace';
  ctx.fillStyle='#fff';ctx.shadowColor='#000';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (3);
  ctx.fillText('HELPER',x+w/2,y-17);
  ctx.restore();
}
function bossDamagePlayer(amount, slowSeconds=0, playerId=1, freezeSeconds=0, damageOverTime=false, jamSeconds=0, fromBossHelper=false) {
  const p = playerId===2 ? playerTwo : student;
  if (!running || !bossModeActive() || p.health<=0 ||
      survivalInvincibleMode || p.dashDuration>0 ||
      (playerId===1 && coopActive() && p1RespawnTimer>0) ||
      (playerId===2 && (!coopActive() || playerTwo.respawnTimer>0))) return;
  // Crowd-control effects still register during ordinary hit cooldowns.
  // Weapon jamming prevents shooting, but players may still move, jump and dash.
  if (jamSeconds > 0) bossApplySilence(playerId, jamSeconds);
  if (freezeSeconds > 0) bossApplyFreeze(playerId, freezeSeconds);
  if (slowSeconds > 0) {
    slowSeconds *= getBossStatusDurationMultiplier();
    if (playerId===2) p.bossSlowRemaining=Math.max(p.bossSlowRemaining||0,slowSeconds);
    else bossSlowRemaining=Math.max(bossSlowRemaining,slowSeconds);
  }
  // Damage-over-time hazards use their own tick rate, not the long normal
  // hit cooldown. Ordinary boss attacks still use the original i-frames.
  if (!damageOverTime && p.damageCooldown > 0) return;
  // Volt, Frost, and Eclipse attacks hit 25% harder.
  // Detention Titan and boss helpers retain their original damage values.
  const adjustedDamage = (fromBossHelper || selectedBossType === 'titan')
    ? amount : amount * 1.25;
  p.health = Math.max(0, p.health - adjustedDamage);
  if (!damageOverTime) p.damageCooldown = SURVIVAL_DAMAGE_COOLDOWN;
  survivalDamageFlash = Math.max(survivalDamageFlash, damageOverTime ? .08 : .22);
  if (!damageOverTime) playSynthSound('zap', .12);
  updateSurvivalHud();
  if (p.health <= 0) {
    if (coopActive()) {
      if (playerId===2) knockOutPlayerTwo();
      else knockOutPlayerOne();
    } else loseGame();
  }
}
// Shadow Leap landing shockwaves apply all four debuffs on a successful hit.
// Durations are exactly 2s of stun and 5s each of jump, weapon and dash jam.
// The normal boss hit checks still protect airborne/dashing/invincible players.
function bossShadowLeapHit(playerId, damage) {
  const p = playerId===2 ? playerTwo : student;
  if (!running || !bossModeActive() || p.health<=0 ||
      survivalInvincibleMode || p.dashDuration>0 ||
      (playerId===1 && coopActive() && p1RespawnTimer>0) ||
      (playerId===2 && (!coopActive() || playerTwo.respawnTimer>0))) return;
  const difficultyScale = getBossStatusDurationMultiplier();
  bossDamagePlayer(damage, 0, playerId, 2/difficultyScale, false, 5/difficultyScale);
  if (p.health>0) {
    bossApplyJumpLock(playerId, 5/difficultyScale);
    bossApplyDashLock(playerId, 5/difficultyScale);
  }
}
function bossShoot(boss, angleOffset, speed, kind, damage, slow=0) {
  const x=boss.x+boss.w/2, y=boss.y+boss.h*.39;
  const target=bossTarget(boss,true);
  const dx=target.x+target.w/2-x, dy=target.y+target.h/2-y;
  const angle=Math.atan2(dy,dx)+angleOffset;
  bossAttackProjectiles.push({x,y,vx:Math.cos(angle)*speed,
    vy:Math.sin(angle)*speed,r:kind==='frost'?14:10,life:4.2,
    kind,damage,slow,trail:[]});
  bossFXBurst(x,y,(kind==='electric'||kind==='static')?'volt':kind,5,32);
}
function bossGroundSlam(boss, kind='titan', jumpKind='') {
  const x=boss.x+boss.w/2;
  const enraged=boss.bossPhase>=2;
  const isFrost=kind==='frost';
  const count=(enraged && !isFrost) ? 2 : 1;
  for(let layer=0;layer<count;layer++) for(const dir of [-1,1]) {
    bossGroundWaves.push({x,y:platforms[0].y-15,
      vx:dir*(isFrost?315:400+layer*125)*(enraged?1.16:1),
      life:3.1,r:isFrost?27:22,damage:isFrost?9:14+layer*3,
      freeze:isFrost?(enraged?2.0:1.8):boss.bossType==='eclipse'?bossEclipseStunSeconds():0,
      slow:!isFrost && enraged && boss.bossType!=='eclipse' ? 2.5 : 0,
      kind:isFrost?'frost':'titan',
      dashLock:!isFrost && boss.bossType==='titan' && !enraged ? 10 : 0,
      shadowLeap:boss.bossType==='eclipse' && jumpKind==='shadow',
      hitPlayers:[]});
  }
  bossWarningBursts.push({x,y:platforms[0].y-4,life:.45,kind});
  bossFXBurst(x,platforms[0].y-15,isFrost?'frost':boss.bossType,23,175);
  playSynthSound(isFrost?'zap':'crunch',.35);
}
// ENRAGED TITAN: telegraphed falling fireballs that scorch small patches of
// the arena. A player can avoid the splash and burning ground by jumping.
function bossTitanFireVolley(boss) {
  const floor = platforms[0];
  if (!floor) return;
  const victims = bossLivingPlayers();
  if (!victims.length) return;
  const launchX = boss.x + boss.w/2;
  const launchY = boss.y + boss.h*.30;
  const gravity = 650;
  const targets = [];
  for (const {p} of victims) {
    const cx = p.x + p.w/2;
    for (const offset of [-82,82]) targets.push(cx+offset);
  }
  // One central fireball makes the solo volley less predictable, without
  // increasing the cooperative volley beyond four projectiles.
  if (victims.length===1) targets.push(victims[0].p.x+victims[0].p.w/2);
  targets.forEach((rawX,i) => {
    const landingX = Math.max(65,Math.min(W-65,rawX));
    const flight = 1.02 + (i%2)*.14;
    const landingY = floor.y - 13;
    bossTitanFireballs.push({
      x:launchX,y:launchY, targetX:landingX,
      vx:(landingX-launchX)/flight,
      vy:(landingY-launchY-.5*gravity*flight*flight)/flight,
      gravity,r:13,life:2.3,trail:[]
    });
  });
  bossFXBurst(launchX,launchY,'titan',20,105);
  boss.bossAttackLabel = 'VOLCANIC FIREBALLS!';
  playSynthSound('crunch',.28);
}
function bossTitanLavaImpact(x) {
  const floor=platforms[0];
  if(!floor)return;
  const pool={x:Math.max(40,Math.min(W-40,x)),y:floor.y-5,
    r:61,life:4.0,maxLife:4.0,cooldowns:{1:0,2:0}};
  bossTitanLava.push(pool);
  // Cap only the temporary lava puddles to avoid excessive overlapping damage.
  if(bossTitanLava.length>12)bossTitanLava.shift();
  bossWarningBursts.push({x:pool.x,y:pool.y,life:.45,kind:'titan'});
  bossFXBurst(pool.x,pool.y,'titan',15,85);
  for(const {id,p} of bossLivingPlayers()) {
    if(!p.grounded || p.y+p.h<floor.y-35)continue;
    if(Math.abs(p.x+p.w/2-pool.x)<pool.r+p.w*.3){
      bossDamagePlayer(12,0,id);
      pool.cooldowns[id]=.9;
    }
  }
  playSynthSound('crunch',.16);
}
function updateBossTitanFire(dt) {
  const floor=platforms[0];
  if(!floor)return;
  for(let i=bossTitanFireballs.length-1;i>=0;i--){
    const b=bossTitanFireballs[i];
    b.trail.push({x:b.x,y:b.y});
    if(b.trail.length>8)b.trail.shift();
    b.x+=b.vx*dt;
    b.y+=b.vy*dt+.5*b.gravity*dt*dt;
    b.vy+=b.gravity*dt;
    b.life-=dt;
    if(b.y+b.r>=floor.y-5){
      bossTitanLavaImpact(b.x);
      bossTitanFireballs.splice(i,1);
    }else if(b.life<=0 || b.y>H+50){
      bossTitanFireballs.splice(i,1);
    }
  }
  for(let i=bossTitanLava.length-1;i>=0;i--){
    const pool=bossTitanLava[i];
    pool.life-=dt;
    if(pool.life<=0){bossTitanLava.splice(i,1);continue;}
    for(const {id,p} of bossLivingPlayers()){
      pool.cooldowns[id]=Math.max(0,(pool.cooldowns[id]||0)-dt);
      if(pool.cooldowns[id]>0 || !p.grounded || p.dashDuration>0)continue;
      if(p.y+p.h<floor.y-35)continue;
      if(Math.abs(p.x+p.w/2-pool.x)>pool.r+p.w*.25)continue;
      bossDamagePlayer(6,0,id);
      pool.cooldowns[id]=.9;
    }
  }
}
// ENRAGED TITAN — MAGMA FLOOD. Lava now covers less than half the arena:
// three generous safe ground sections separate the molten lanes. The preview
// and damage use the same safe-zone data so the visuals match the hitboxes.
function bossTitanStartFlood(boss) {
  if (bossTitanFlood) return false; // no overlapping floods or warning resets
  if (!bossLivingPlayers().length || !platforms[0]) return false;
  // Three evenly spaced safe zones cover about 57% of the 1100px arena.
  // Their wide gaps remain reachable during the original 1.85s warning.
  const safe=[.17,.50,.83].map(fraction=>({
    x:W*fraction,r:Math.min(110,W*.095)
  }));
  bossTitanFlood={warning:1.85,life:4.5,maxLife:4.5,safe,
    hitCooldowns:{1:0,2:0}};
  bossFXBurst(boss.x+boss.w/2,platforms[0].y-10,'titan',22,160);
  boss.bossAttackLabel='MAGMA FLOOD — REACH THE SAFE ZONES!';
  boss.bossAttackLabelTimer=2.15;
  playSynthSound('crunch',.30);
  return true;
}
function bossTitanFloodSafe(x,halfWidth=0) {
  return bossTitanFlood && bossTitanFlood.safe.some(z=>
    Math.abs(x-z.x)+halfWidth*.65<=z.r);
}
function updateBossTitanFlood(dt) {
  const f=bossTitanFlood;
  if(!f) return;
  if(f.warning>0) {
    f.warning=Math.max(0,f.warning-dt);
    return; // telegraph never deals damage
  }
  f.life-=dt;
  if(f.life<=0){bossTitanFlood=null;return;}
  const floor=platforms[0];
  if(!floor)return;
  for(const {id,p} of bossLivingPlayers()) {
    f.hitCooldowns[id]=Math.max(0,(f.hitCooldowns[id]||0)-dt);
    // Airborne players and players entirely on a safe island are unharmed.
    if(!p.grounded || p.dashDuration>0 || p.y+p.h<floor.y-28 ||
       bossTitanFloodSafe(p.x+p.w/2,p.w) || f.hitCooldowns[id]>0) continue;
    bossDamagePlayer(14,0,id);
    f.hitCooldowns[id]=.65;
  }
}
function bossStartHighJump(boss, kind) {
  // High arcs have a true airborne hitbox: players can run underneath the boss.
  // Slam waves are spawned ONLY when the boss lands, never at takeoff.
  boss.bossJumpKind=kind;
  boss.bossJumpTotal=kind==='seismic'?1.62:kind==='shadow'?1.54:1.50;
  boss.bossJumpTime=boss.bossJumpTotal;
  boss.bossJumpHeight=kind==='seismic'?415:kind==='shadow'?400:
    boss.bossType==='eclipse'?390:(boss.bossPhase>=2?175:135);
  boss.bossJumpTrailTimer=0;
  boss.bossDashTime=0;boss.bossDashPrep=0;
  boss.bossAttackLabel=kind==='seismic'?'SEISMIC LEAP — SLAM ON LANDING!':
    kind==='shadow'?'SHADOW LEAP — DODGE THE LANDING!':'FROST JUMP!';
  boss.bossAttackLabelTimer=boss.bossJumpTotal;
  bossFXBurst(boss.x+boss.w/2,platforms[0].y-10,boss.bossType,16,95);
  playSynthSound(kind==='frost'?'zap':'crunch',.24);
}
function bossFrostJump(boss) { bossStartHighJump(boss,'frost'); }
function bossVoltStorm(boss) {
  // Lightning markers lock onto each living player's current location.
  // Professor Volt gets a 1.35-second warning so players can react
  // before the lightning actually hits. Eclipse's copied attack keeps its timing.
  const lightningWarningSeconds = boss.bossType === 'volt' ? 1.35 : (boss.bossPhase === 2 ? .62 : .88);
  for(const {p} of bossLivingPlayers()) {
    bossLightningStrikes.push({x:Math.max(45,Math.min(W-45,p.x+p.w/2)),
      timer:lightningWarningSeconds,flash:0,hitPlayers:[],
      radius:boss.bossPhase>=2?62:48,damage:boss.bossPhase>=2?17:12,
      freeze:boss.bossType==='eclipse'?bossEclipseStunSeconds():(boss.bossPhase>=2?1.35:0),
      jam:boss.bossType==='eclipse' && !bossEclipseStunSeconds()?5:0});
  }
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.35,boss.bossType,17,90);
  boss.bossAttackLabel = 'LIGHTNING STORM!';
  playSynthSound('zap',.3);
}
// Professor Volt's three additional attacks are exclusive to his Boss Fight.
// Teleportation is signaled by a visible landing marker, and is not instant
// damage. The follow-up volley starts only after he materializes.
function bossVoltTeleport(boss) {
  const target=bossTarget(boss,true);
  const targetX=target.x+target.w/2;
  const bossCenter=boss.x+boss.w/2;
  const retreat=boss.hp<=boss.maxHp*.10;
  const flank=targetX < W/2 ? 1 : -1;
  const desired=retreat ? (targetX < W/2 ? W-boss.w-18 : 18) :
    targetX+flank*(boss.w/2+target.w/2+165)-boss.w/2;
  const destination=Math.max(18,Math.min(W-boss.w-18,desired));
  // Prevent no-op teleports: use the other flank when the first is too close.
  boss.bossTeleportX=Math.abs(destination-boss.x)>100 ? destination :
    Math.max(18,Math.min(W-boss.w-18,targetX-flank*265-boss.w/2));
  // Enraged Volt has a much shorter teleport telegraph (0.50s vs 0.85s).
  const blinkWarning=boss.bossPhase>=2?.50:.85;
  boss.bossTeleportTimer=blinkWarning;
  boss.bossTeleportTotal=blinkWarning;
  boss.bossAttackLabel=boss.bossPhase>=2?
    'BLINK SHIFT — QUICK TELEPORT!':'BLINK SHIFT — WATCH THE GOLDEN MARKER!';
  boss.bossAttackLabelTimer=boss.bossPhase>=2?1.10:1.45;
  bossFXBurst(bossCenter,boss.y+boss.h*.5,'volt',12,75);
  playSynthSound('zap',.21);
}
function bossVoltArcTraps(boss) {
  const target=bossTarget(boss,true);
  const middle=target.x+target.w/2;
  // Normal: 3 traps. Enraged: always 5 evenly spaced lightning traps.
  // Clamp the whole enraged pattern rather than individual strikes so traps
  // stay distinct even if the target is against an arena wall.
  const enraged=boss.bossPhase>=2;
  const offsets=enraged?[-240,-120,0,120,240]:[-185,0,185];
  const patternCenter=enraged?
    Math.max(48+240,Math.min(W-48-240,middle)):middle;
  for(const offset of offsets) {
    const x=Math.max(48,Math.min(W-48,patternCenter+offset));
    // Keep the original normal-mode overlap guard. Enraged mode always
    // creates all five strikes, even if another warning is still active.
    if(!enraged && bossLightningStrikes.some(b=>b.timer>0 && Math.abs(b.x-x)<45))continue;
    bossLightningStrikes.push({x,timer:1.25,flash:0,hitPlayers:[],
      radius:34,damage:enraged?15:10,freeze:0,jam:0});
  }
  boss.bossAttackLabel='ARC TRAPS — DODGE THE MARKERS!';
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'volt',12,85);
  playSynthSound('zap',.23);
}
function bossVoltThunderLance(boss) {
  // Faster, harder-hitting narrow lightning bolts, instead of another fan.
  bossShoot(boss,0,boss.bossPhase>=2?620:510,'electric',boss.bossPhase>=2?20:16);
  if(boss.bossPhase>=2) {
    bossShoot(boss,-.095,550,'electric',12);
    bossShoot(boss,.095,550,'electric',12);
  }
  boss.bossAttackLabel='THUNDER LANCE!';
  playSynthSound('zap',.34);
}
function bossEclipsePulse(boss) {
  const target=bossTarget(boss,true);
  bossEclipsePulses.push({x:Math.max(110,Math.min(W-110,target.x+target.w/2)),
    y:platforms[0].y-24, timer:.78, flash:0,
    radius:boss.bossPhase>=2?145:112,damage:boss.bossPhase>=2?18:13,
    // Eclipse Pulse stuns in every phase (including Normal), instead of jamming weapons.
    freeze:Math.max(1.15,bossEclipseStunSeconds()),jam:0,hitPlayers:[]});
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.35,'eclipse',19,120);
  boss.bossAttackLabel = 'ECLIPSE PULSE!';
  playSynthSound('zap',.26);
}
// Additional stage-scaled boss attacks. These reuse the existing telegraphed
// projectiles, lightning markers, ground waves and void pulses so visuals,
// damage rules, and performance limits remain consistent with Boss Fight.
function bossVoltChainGrid(boss) {
  const victim=bossTarget(boss,true), center=victim.x+victim.w/2;
  const rage=boss.bossPhase>=2, offsets=rage?[-220,-110,0,110,220]:[-155,0,155];
  const half=rage?220:155;
  const safeCenter=Math.max(50+half,Math.min(W-50-half,center));
  offsets.forEach((offset,i)=>bossLightningStrikes.push({
    x:safeCenter+offset,timer:(rage?.88:1.18)+i*.13,flash:0,hitPlayers:[],
    radius:rage?39:33,damage:rage?16:10,freeze:rage?.55:0,jam:0
  }));
  boss.bossAttackLabel=rage?'OVERCHARGED CHAIN GRID!':'CHAIN GRID — WATCH THE STRIKES!';
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'volt',12,80);
  playSynthSound('zap',.23);
}
function bossVoltStaticSpiral(boss) {
  const rage=boss.bossPhase>=2;
  const offsets=rage?[-.42,-.28,-.14,0,.14,.28,.42]:[-.30,-.15,0,.15,.30];
  for(const offset of offsets) bossShoot(boss,offset,rage?470:355,'electric',rage?13:9);
  boss.bossAttackLabel=rage?'SUPERCHARGED STATIC SPIRAL!':'STATIC SPIRAL!';
  playSynthSound('zap',.26);
}
// STATIC SNARE: a distinct Professor Volt projectile fan that slows movement
// instead of applying the usual electric projectile jump lock. Enraged Volt
// fires more snares, with longer slow duration and slightly higher damage.
function bossVoltStaticSnare(boss) {
  const rage=boss.bossPhase>=2;
  const angles=rage?[-.38,-.19,0,.19,.38]:[-.26,0,.26];
  for(const angle of angles) {
    bossShoot(boss,angle,rage?320:265,'static',rage?10:7,rage?4.2:2.7);
    const shot=bossAttackProjectiles[bossAttackProjectiles.length-1];
    shot.r=rage?15:13;
  }
  boss.bossAttackLabel=rage?'OVERCHARGED STATIC SNARE — LONG SLOW!':
    'STATIC SNARE — AVOID THE SLOW!';
  boss.bossAttackLabelTimer=1.8;
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.39,'volt',13,85);
  playSynthSound('zap',.27);
}
// Professor Volt crowd-control additions: separate telegraphed lightning,
// moving stun bolts and jumpable floor currents. The existing boss damage
// routine applies Easy/Normal/Hard status-duration scaling exactly once.
function bossVoltCapacitorBolts(boss) {
  const rage=boss.bossPhase>=2;
  const angles=rage?[-.30,-.15,0,.15,.30]:[-.19,0,.19];
  for(const angle of angles) {
    bossShoot(boss,angle,rage?355:295,'static',rage?9:6,rage?3.3:2.0);
    const shot=bossAttackProjectiles[bossAttackProjectiles.length-1];
    shot.r=rage?14:12;
    shot.freeze=rage?1.05:.55;
  }
  boss.bossAttackLabel=rage?'OVERCHARGED CAPACITOR — STUN & SLOW!':
    'CAPACITOR BOLTS — STUN & SLOW!';
  boss.bossAttackLabelTimer=1.7;
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.39,'volt',14,90);
  playSynthSound('zap',.26);
}
function bossVoltThunderCage(boss) {
  const rage=boss.bossPhase>=2;
  const target=bossTarget(boss,true);
  const center=target.x+target.w/2;
  const offsets=rage?[-210,-70,70,210]:[-125,0,125];
  const half=rage?210:125;
  const safeCenter=Math.max(48+half,Math.min(W-48-half,center));
  for(const offset of offsets) bossLightningStrikes.push({
    x:safeCenter+offset,timer:rage?.93:1.30,flash:0,hitPlayers:[],
    radius:rage?42:34,damage:rage?12:8,
    freeze:rage?1.2:.65,slow:rage?3.6:2.3,jam:0
  });
  boss.bossAttackLabel=rage?'OVERCHARGED THUNDER CAGE — MOVE!':
    'THUNDER CAGE — DODGE THE STUN!';
  boss.bossAttackLabelTimer=1.8;
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'volt',15,110);
  playSynthSound('zap',.28);
}
function bossVoltGroundingSurge(boss) {
  // Floor-only currents can be avoided by jumping over them. Each wave
  // remembers players already hit so it cannot repeatedly stun one target.
  if(!platforms[0])return;
  const rage=boss.bossPhase>=2;
  const x=boss.x+boss.w/2,y=platforms[0].y-15;
  const speeds=rage?[245,355]:[275];
  for(const speed of speeds) for(const direction of [-1,1])
    bossGroundWaves.push({x,y,vx:direction*speed,life:3.1,r:rage?25:21,
      damage:rage?11:7,freeze:rage?.95:.45,slow:rage?3.2:1.9,
      kind:'volt',hitPlayers:[]});
  bossWarningBursts.push({x,y:platforms[0].y-4,life:.45,kind:'volt'});
  boss.bossAttackLabel=rage?'OVERCHARGED GROUNDING SURGE — JUMP!':
    'GROUNDING SURGE — JUMP THE CURRENTS!';
  boss.bossAttackLabelTimer=1.8;
  bossFXBurst(x,y,'volt',17,120);
  playSynthSound('zap',.30);
}
function bossFrostShardFan(boss) {
  const rage=boss.bossPhase>=2;
  for(const offset of (rage?[-.44,-.30,-.15,0,.15,.30,.44]:[-.32,-.16,0,.16,.32]))
    bossShoot(boss,offset,rage?385:315,'frost',rage?12:8,rage?4.5:2.8);
  boss.bossAttackLabel=rage?'BLIZZARD SHARD FAN!':'ICE SHARD FAN!';
  playSynthSound('zap',.23);
}
function bossFrostPermafrost(boss) {
  // These visible ice patches make the floor slippery; they do not damage on spawn.
  const target=bossTarget(boss,true), center=target.x+target.w/2;
  const rage=boss.bossPhase>=2, offsets=rage?[-240,-160,-80,0,80,160,240]:[-155,0,155];
  for(const offset of offsets) bossMakeIce(Math.max(35,Math.min(W-35,center+offset)));
  bossFXBurst(center,platforms[0].y-10,'frost',rage?19:11,105);
  boss.bossAttackLabel=rage?'PERMAFROST FIELD — WIDE FREEZE!':'PERMAFROST FIELD!';
  playSynthSound('zap',.20);
}
function bossFrostGlacialRipple(boss) {
  // Enraged-only: fast frost waves along the ground, dodge by jumping.
  const x=boss.x+boss.w/2, floor=platforms[0].y-15;
  for(const speed of [300,415]) for(const direction of [-1,1])
    bossGroundWaves.push({x,y:floor,vx:direction*speed,life:3.0,r:25,
      damage:11,freeze:1.7,slow:0,kind:'frost',hitPlayers:[]});
  bossFXBurst(x,floor,'frost',18,125);
  boss.bossAttackLabel='GLACIAL RIPPLE — JUMP!';
  playSynthSound('zap',.28);
}
function bossTitanMoltenFan(boss) {
  const rage=boss.bossPhase>=2;
  for(const offset of (rage?[-.35,-.23,-.11,0,.11,.23,.35]:[-.26,-.13,0,.13,.26]))
    bossShoot(boss,offset,rage?390:295,'titan',rage?14:10);
  boss.bossAttackLabel=rage?'INFERNO SHARD FAN!':'MOLTEN SHARD FAN!';
  playSynthSound('crunch',.25);
}
function bossTitanQuakeTrain(boss) {
  // Ground-level shockwaves: normal phase has two per direction,
  // enraged phase has three; airborne players can pass over them.
  const rage=boss.bossPhase>=2,x=boss.x+boss.w/2;
  for(let n=0;n<(rage?3:2);n++) for(const dir of [-1,1])
    bossGroundWaves.push({x,y:platforms[0].y-15,vx:dir*(285+n*100),
      life:3.2,r:20,damage:rage?15:10,freeze:0,slow:rage?1.1:0,
      kind:'titan',dashLock:0,hitPlayers:[]});
  bossFXBurst(x,platforms[0].y-15,'titan',19,150);
  boss.bossAttackLabel=rage?'MEGA QUAKE TRAIN — JUMP!':'QUAKE TRAIN — JUMP!';
  playSynthSound('crunch',.32);
}
function bossTitanCinderCross(boss) {
  // Enraged-only, five falling cinders with predictable ground landing points.
  const floor=platforms[0],target=bossTarget(boss,true);
  if(!floor)return;
  const cx=target.x+target.w/2,launchX=boss.x+boss.w/2;
  const launchY=boss.y+boss.h*.3,gravity=650;
  [-205,-105,0,105,205].forEach((offset,i)=>{
    const landingX=Math.max(55,Math.min(W-55,cx+offset));
    const flight=1.10+(i%2)*.12, landingY=floor.y-13;
    bossTitanFireballs.push({x:launchX,y:launchY,targetX:landingX,
      vx:(landingX-launchX)/flight,
      vy:(landingY-launchY-.5*gravity*flight*flight)/flight,
      gravity,r:13,life:2.5,trail:[]});
  });
  bossFXBurst(launchX,launchY,'titan',18,100);
  boss.bossAttackLabel='CINDER CROSS — FALLING FIRE!';
  playSynthSound('crunch',.29);
}
function bossEclipseVoidTrident(boss) {
  const stage=boss.bossPhase;
  const offsets=stage>=3?[-.42,-.30,-.18,-.06,.06,.18,.30,.42]:
    stage===2?[-.33,-.22,-.11,0,.11,.22,.33]:[-.20,0,.20];
  for(const offset of offsets)
    bossShoot(boss,offset,stage>=3?460:stage===2?405:325,'eclipse',
      stage>=3?16:stage===2?13:10);
  boss.bossAttackLabel=stage>=3?'MERCILESS VOID TRIDENT!':
    stage===2?'ENRAGED VOID TRIDENT!':'VOID TRIDENT!';
  playSynthSound('zap',.28);
}
function bossEclipseUmbralSeals(boss) {
  const target=bossTarget(boss,true),center=target.x+target.w/2;
  const stage=boss.bossPhase, offsets=stage>=3?[-250,-85,85,250]:[-160,0,160];
  for(const offset of offsets) bossEclipsePulses.push({
    x:Math.max(90,Math.min(W-90,center+offset)),y:platforms[0].y-24,
    timer:stage>=3?.78:1.05,flash:0,radius:stage>=3?95:83,
    damage:stage>=3?18:13,freeze:bossEclipseStunSeconds(),
    jam:bossEclipseStunSeconds()?0:stage>=3?5:3,hitPlayers:[]
  });
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'eclipse',15,110);
  boss.bossAttackLabel=stage>=3?'MERCILESS UMBRAL SEALS!':'UMBRAL SEALS — EVADE THE CIRCLES!';
  playSynthSound('zap',.28);
}
function bossEclipseNightfall(boss) {
  const stage=boss.bossPhase;
  for(const offset of (stage>=3?[-.48,-.32,-.16,0,.16,.32,.48]:[-.35,-.18,0,.18,.35]))
    bossShoot(boss,offset,stage>=3?465:385,'eclipse',stage>=3?17:12);
  boss.bossAttackLabel=stage>=3?'MERCILESS NIGHTFALL!':'NIGHTFALL BARRAGE!';
  playSynthSound('zap',.28);
}
function bossEclipseConvergence(boss) {
  // Merciless-only: a short warning before three focused void zones appear.
  const victim=bossTarget(boss,true),center=victim.x+victim.w/2;
  for(const offset of [-165,0,165]) bossEclipsePulses.push({
    x:Math.max(110,Math.min(W-110,center+offset)),y:platforms[0].y-24,
    timer:.72,flash:0,radius:105,damage:20,
    freeze:bossEclipseStunSeconds(),jam:bossEclipseStunSeconds()?0:5,hitPlayers:[]
  });
  boss.bossAttackLabel='VOID CONVERGENCE — MOVE!';
  bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'eclipse',22,140);
  playSynthSound('zap',.33);
}
function bossTitanChargeAttack(boss,rage) {
  if(rage) {
    bossGroundSlam(boss,'titan');
    boss.bossAttackLabel='MAGMA DOUBLE SLAM!';
  } else {
    boss.bossAttackLabel='TITAN CHARGE!';
    playSynthSound('crunch',.20);
  }
  boss.bossDashTime=rage?.70:.62;
  boss.bossDashHitPlayers=[];
  boss.bossDashTrailTimer=0;
  const target=bossTarget(boss,true);
  boss.bossDashDirection=target.x+target.w/2>=boss.x+boss.w/2?1:-1;
}
function bossReleaseAttack(boss) {
  if (!bossModeActive() || boss.hp<=0 || boss.bossWindowState==='attack') return;
  const type=boss.bossType,cycle=bossAttackCounter++;
  const rage=boss.bossPhase>=2;
  if(type==='volt') {
    // Normal: seven attacks, including Capacitor Bolts. Enraged: all eleven.
    // Enraged-only: Chain Grid, Thunder Cage, Grounding Surge, Lightning Storm.
    // Track Volt's own rotation so the shield drops only after every currently
    // available attack has actually been performed once, even after a phase change.
    const voltAttacks = rage ? BOSS_VOLT_ENRAGED_ATTACKS : BOSS_VOLT_NORMAL_ATTACKS;
    const voltIndex = (boss.bossVoltAttackIndex || 0) % voltAttacks.length;
    const voltAttack = voltAttacks[voltIndex];
    boss.bossVoltAttackIndex = (voltIndex + 1) % voltAttacks.length;
    switch(voltAttack) {
      case 0:
        for(const offset of (rage?[-.32,-.16,0,.16,.32]:[-.20,0,.20]))
          bossShoot(boss,offset,rage?435:370,'electric',rage?13:11);
        boss.bossAttackLabel='VOLT BARRAGE!';playSynthSound('zap',.27);break;
      case 1:bossVoltTeleport(boss);break;
      case 2:bossVoltArcTraps(boss);break;
      case 3:bossVoltThunderLance(boss);break;
      case 4:bossVoltChainGrid(boss);break;
      case 5:bossVoltStaticSpiral(boss);break;
      case 6:bossVoltStaticSnare(boss);break;
      case 7:bossVoltCapacitorBolts(boss);break;
      case 8:bossVoltThunderCage(boss);break;
      case 9:bossVoltGroundingSurge(boss);break;
      case 10:bossVoltStorm(boss);break;
    }
  } else if(type==='frost') {
    // Frost Jump and Glacial Ripple unlock at 50% HP.
    switch(cycle%(rage?5:3)) {
      case 0:
        for(const offset of (rage?[-.24,0,.24]:[-.12,.12]))
          bossShoot(boss,offset,rage?335:295,'frost',rage?11:9,rage?4.2:3.2);
        boss.bossAttackLabel='FROST ORBS!';playSynthSound('zap',.18);break;
      case 1:bossFrostShardFan(boss);break;
      case 2:bossFrostPermafrost(boss);break;
      case 3:bossFrostJump(boss);break;
      case 4:bossFrostGlacialRipple(boss);break;
    }
  } else if(type==='titan') {
    // Stage 1: charge, seismic jump, shard fan, quake train.
    // Stage 2: empowered versions, cinder cross, fire volley, magma flood.
    const n=(boss.bossTitanAttackCycle=(boss.bossTitanAttackCycle||0)+1);
    if(!rage) {
      switch(n%4) {
        case 0:bossTitanChargeAttack(boss,false);break;
        case 1:bossStartHighJump(boss,'seismic');break;
        case 2:bossTitanMoltenFan(boss);break;
        case 3:bossTitanQuakeTrain(boss);break;
      }
    } else {
      switch(n%7) {
        case 0:bossTitanChargeAttack(boss,true);break;
        case 1:bossTitanFireVolley(boss);break;
        case 2:bossTitanMoltenFan(boss);break;
        case 3:bossTitanQuakeTrain(boss);break;
        case 4:bossTitanCinderCross(boss);break;
        case 5:bossStartHighJump(boss,'seismic');break;
        case 6:if(!bossTitanStartFlood(boss))bossTitanFireVolley(boss);break;
      }
    }
  } else if(type==='eclipse') {
    // Eclipse stage 1: three projectile patterns; stage 2: elemental and
    // void abilities; stage 3 (20% HP): faster, denser Merciless attacks.
    const stage=boss.bossPhase;
    if(stage===1) {
      switch(cycle%3) {
        case 0:
          for(const offset of [-.16,0,.16])bossShoot(boss,offset,340,'eclipse',12);
          boss.bossAttackLabel='SHADOW BOLTS!';playSynthSound('zap',.22);break;
        case 1:bossEclipseVoidTrident(boss);break;
        case 2:
          for(const offset of [-.27,-.09,.09,.27])bossShoot(boss,offset,355,'eclipse',11);
          boss.bossAttackLabel='DARK CROSSBURST!';playSynthSound('zap',.23);break;
      }
    } else {
      switch(cycle%(stage>=3?9:7)) {
        case 0:bossVoltStorm(boss);break;
        case 1:bossFrostJump(boss);break;
        case 2:bossEclipsePulse(boss);break;
        case 3:bossStartHighJump(boss,'shadow');break;
        case 4:bossEclipseVoidTrident(boss);break;
        case 5:bossEclipseUmbralSeals(boss);break;
        case 6:bossEclipseNightfall(boss);break;
        case 7:bossEclipseConvergence(boss);break;
        case 8:bossEclipseNightfall(boss);break;
      }
    }
  }
  boss.bossAttackLabelTimer=Math.max(boss.bossAttackLabelTimer||0,1.45);
  // Keep the shield up until the boss has performed every attack in its
  // current-stage rotation once. Let the last attack finish before exposing it.
  if (boss.bossWindowState === 'guard') {
    boss.bossGuardAttacksRemaining = Math.max(0, boss.bossGuardAttacksRemaining - 1);
    if (boss.bossGuardAttacksRemaining === 0) {
      // Allow the final attack of this rotation to actually happen.
      // Open the shield after its travel / windup has had time to resolve.
      boss.bossDamageWindowPending = true;
      boss.bossDamageWindowDelay = 1.65;
      boss.bossAttackTimer = Math.max(boss.bossAttackTimer, 4.5);
    }
  }
}
// Distinct dash styles: Volt = lightning-fast stun; Frost = slow, icy
// glacier drift; Titan = heavy molten charge; Eclipse = weapon-jamming void rush.
// Dash travel speed is halved too; windups, cooldowns, and abilities stay unchanged.
const BOSS_DASH_STYLE = {
  volt:    {normal:425, enraged:510, duration:.33, prep:.33, cooldown:6.4, name:'ARC FLASH DASH!'},
  frost:   {normal:122.5, enraged:157.5, duration:1.15, prep:.55, cooldown:6.9, name:'GLACIER DRIFT!'},
  titan:   {normal:202.5, enraged:262.5, duration:.66, prep:.50, cooldown:6.2, name:'MOLTEN CHARGE!'},
  eclipse: {normal:221, enraged:276.25, duration:.46, prep:.30, cooldown:6.6, name:'VOID RUSH!'}
};
function bossDashContact(boss) {
  if (!boss.bossDashHitPlayers) boss.bossDashHitPlayers=[];
  for (const {id,p} of bossLivingPlayers()) {
    if (boss.bossDashHitPlayers.includes(id)) continue;
    if (p.x+p.w < boss.x-12 || p.x > boss.x+boss.w+12 ||
        p.y+p.h < boss.y+28 || p.y > boss.y+boss.h) continue;
    boss.bossDashHitPlayers.push(id);
    if (p.dashDuration>0 || survivalInvincibleMode) continue;
    if (boss.bossType==='volt') {
      bossDamagePlayer(boss.bossPhase>=2?11:7,0,id,boss.bossPhase>=2?.75:.50);
    } else if (boss.bossType==='frost') {
      bossDamagePlayer(5,boss.bossPhase>=2?3.2:2.4,id);
    } else if (boss.bossType==='titan') {
      bossDamagePlayer(boss.bossPhase>=2?14:10,1.6,id);
    } else if (boss.bossType==='eclipse') {
      const stun = bossEclipseStunSeconds();
      bossDamagePlayer(8,0,id,stun);
      if (!stun) bossApplySilence(id,5);
    }
  }
}
function bossDashDropField(boss, dt) {
  if (boss.bossType!=='frost' && boss.bossType!=='titan') return;
  boss.bossDashTrailTimer=(boss.bossDashTrailTimer||0)-dt;
  if (boss.bossDashTrailTimer>0) return;
  boss.bossDashTrailTimer=boss.bossType==='frost'?.22:.17;
  bossDashFields.push({x:boss.x+boss.w/2, y:platforms[0].y-5,
    kind:boss.bossType==='frost'?'ice':'fire',
    r:boss.bossType==='frost'?48:42,
    life:boss.bossType==='frost'?3.3:3.0,
    cooldowns:{1:0,2:0}});
}
function updateBossDashFields(dt) {
  for(let i=bossDashFields.length-1;i>=0;i--) {
    const f=bossDashFields[i];
    f.life-=dt;
    if(f.life<=0){bossDashFields.splice(i,1);continue;}
    for (const {id,p} of bossLivingPlayers()) {
      // Footprints stay on the ground; jumping and dashing avoid them.
      if (!p.grounded || p.dashDuration>0) continue;
      if (Math.abs(p.x+p.w/2-f.x)>f.r+p.w*.25) continue;
      if (f.kind==='ice') {
        // Keep Frost Principal's existing ice slow and damage unchanged.
        f.cooldowns[id]=Math.max(0,(f.cooldowns[id]||0)-dt);
        const sharedCooldown=id===2 ? (playerTwo.bossFieldHitCooldown||0) : bossFieldHitCooldownP1;
        if (f.cooldowns[id]>0 || sharedCooldown>0) continue;
        if(id===2) playerTwo.bossFieldHitCooldown=.82;
        else bossFieldHitCooldownP1=.82;
        bossDamagePlayer(3,2.0,id);
        f.cooldowns[id]=1.0;
      } else {
        // Detention Titan: 2 HP every 0.2 seconds = about 10 HP/sec.
        // One shared timer per player prevents overlapping fire tracks from
        // multiplying damage, and normal boss hit i-frames don't block DoT.
        const remaining=id===2 ? (playerTwo.bossFireTrailTick||0) : bossFireTrailTickP1;
        if (remaining>0) continue;
        bossDamagePlayer(2,0,id,0,true);
        if(id===2) playerTwo.bossFireTrailTick=.2;
        else bossFireTrailTickP1=.2;
      }
    }
  }
}
// Volt and Frost switch to evasive movement below 10% HP. Titan and Eclipse
// keep their established aggressive patterns. Bosses continue attacking while
// retreating, and turn around at arena edges instead of becoming stuck.
function bossIsRetreating(boss) {
  return (boss.bossType==='volt' || boss.bossType==='frost') &&
    boss.hp>0 && boss.hp<=boss.maxHp*.10;
}
function bossPursuitVelocity(boss, target, def, slow, fraction = 1) {
  if (!bossLivingPlayers().length) return 0;
  const dx = target.x + target.w / 2 - (boss.x + boss.w / 2);
  const contactDistance = (boss.w + target.w) / 2 - 6;
  if (bossIsRetreating(boss)) {
    // Run away while nearby, but stop once a reasonable gap has opened.
    if (Math.abs(dx)>340) return 0;
    const away=dx>=0?-1:1;
    const room=away<0 ? boss.x-12 : W-boss.w-12-boss.x;
    if(room<18) return 0;
    return away*def.speed*slow*1.65*fraction;
  }
  if (Math.abs(dx) <= contactDistance) return 0;
  return Math.sign(dx) * def.speed * slow * (boss.bossPhase >= 2 ? 1.22 : 1) * fraction;
}
// Bosses only leave the ground during explicit scripted jump attacks
// (Frost Jump, Seismic Slam, Shadow Leap). No natural movement hops.
function updateBossTeacher(boss, dt) {
  if (boss.hp<=0) return;
  advanceBossCombatWindow(boss, dt);
  if (boss.bossDamageWindowPending) {
    boss.bossDamageWindowDelay = Math.max(0, boss.bossDamageWindowDelay - dt);
    if (boss.bossDamageWindowDelay === 0 && boss.bossJumpTime <= 0 &&
        boss.bossTeleportTimer <= 0 && boss.bossDashTime <= 0 &&
        boss.bossDashPrep <= 0) bossBeginDamageWindow(boss);
  }
  const def=BOSS_TYPES[boss.bossType] || BOSS_TYPES.volt;
  // Eclipse gains a THIRD phase at 20% HP. Merciless alternates between
  // 1 second visible and 2 seconds completely hidden, in a 3-second cycle.
  // The boss remains targetable and keeps its hitbox while invisible.
  if(boss.bossType==='eclipse' && boss.bossPhase===2 && boss.hp<=boss.maxHp*.20) {
    boss.bossPhase=3;
    boss.bossMercilessClock=0;
    boss.bossMercilessVanishCooldown=5.5;
    boss.bossPhaseFlash=2.3;
    bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,'eclipse',24,210);
    survivalChestNotice='HEADMASTER ECLIPSE — MERCILESS MODE!';
    survivalChestNoticeTimer=3;
    bossWarningBursts.push({x:boss.x+boss.w/2,y:platforms[0].y-4,life:.65,maxLife:.65,kind:'eclipse'});
    playSynthSound('zap',.48);
  }
  if(boss.bossPhase===3 && boss.bossType==='eclipse') {
    boss.bossMercilessClock+=dt;
    // The Merciless veil is also an attack: don't trigger it while vulnerable.
    if (boss.bossWindowState !== 'attack') boss.bossMercilessVanishCooldown-=dt;
    if(boss.bossWindowState !== 'attack' && boss.bossMercilessVanishCooldown<=0) {
      const living=bossLivingPlayers();
      if(living.length) {
        const victim=living[Math.floor(Math.random()*living.length)];
        bossApplyFreeze(victim.id,bossEclipseStunSeconds());
        survivalChestNotice='MERCILESS VEIL — STUN!';
        survivalChestNoticeTimer=1.5;
      }
      boss.bossMercilessVanishCooldown=8+Math.random()*4;
    }
  }
  // Each boss transforms into its own enraged form at 50% HP.
  if(boss.bossPhase===1 && boss.hp<=boss.maxHp*.5) {
    boss.bossPhase=2;
    boss.bossPhaseFlash=2.3;
    bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.4,boss.bossType,24,180);
    boss.bossAttackTimer=Math.min(boss.bossAttackTimer,.75);
    // Enraged bosses become more aggressive, but never chain dashes without a gap.
    boss.bossDashCooldown=Math.min(boss.bossDashCooldown||0,1.7);
    survivalChestNotice=def.name+(boss.bossType==='eclipse'?' — ENRAGED STUN ATTACKS!':' — ENRAGED FORM!');
    survivalChestNoticeTimer=2.5;
    bossWarningBursts.push({x:boss.x+boss.w/2,y:platforms[0].y-4,life:.45,kind:boss.bossType});
    playSynthSound('zap',.45);
  }
  if (bossIsRetreating(boss) && !boss.bossRetreatAnnounced) {
    boss.bossRetreatAnnounced=true;
    boss.bossPhaseFlash=Math.max(boss.bossPhaseFlash||0,1.25);
    boss.bossAttackLabel='CRITICAL HP — EVASIVE MODE!';
    boss.bossAttackLabelTimer=2.0;
    bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.5,boss.bossType,15,110);
  }
  boss.bossPhaseFlash=Math.max(0,(boss.bossPhaseFlash||0)-dt);
  boss.bossAttackLabelTimer=Math.max(0,(boss.bossAttackLabelTimer||0)-dt);
  boss.bossFlash=Math.max(0,(boss.bossFlash||0)-dt);
  boss.pixelBeamSlowRemaining=Math.max(0,(boss.pixelBeamSlowRemaining||0)-dt);
  boss.bossDashCooldown=Math.max(0,(boss.bossDashCooldown||0)-dt);
  const target=bossTarget(boss);
  boss.facing=target.x+target.w/2>=boss.x+boss.w/2?1:-1;
  const slow=boss.pixelBeamSlowRemaining>0?.55:1;
  // During vulnerability bosses dodge horizontally without jumping or attacking.
  // Do not progress offensive windups, dashes, teleports or slams here.
  if (boss.bossWindowState === 'attack') {
    boss.vx = bossEvasionVelocity(boss, target, def, dt) * slow;
    boss.bossWindup = 0;
    boss.bossDashTime = 0;
    boss.bossDashPrep = 0;
    boss.bossTeleportTimer = 0;
    boss.bossJumpTime = 0;
    boss.bossJumpKind = '';
    // Evasion is ground-based; bosses only jump for scripted special moves.
  } else if(boss.bossTeleportTimer>0) {
    // Do not move the collision box until the telegraph finishes.
    boss.bossTeleportTimer=Math.max(0,boss.bossTeleportTimer-dt);
    boss.vx=0;
    if(boss.bossTeleportTimer===0) {
      bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.48,'volt',15,105);
      boss.x=boss.bossTeleportX;
      bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.48,'volt',17,115);
      // Aimed follow-up bolts, with normal projectile travel and dodge time.
      for(const offset of [-.14,.14]) bossShoot(boss,offset,370,'electric',10);
      boss.bossAttackLabel='BLINK SHIFT — ARC VOLLEY!';
      boss.bossAttackLabelTimer=1.0;
      playSynthSound('zap',.30);
    }
  } else if(boss.bossJumpTime>0) {
    boss.bossJumpTime=Math.max(0,boss.bossJumpTime-dt);
    // Slow horizontal steering gives room to pass beneath Titan and Eclipse.
    const highLeap=boss.bossJumpHeight>=300;
    boss.vx=bossPursuitVelocity(boss,target,def,slow,highLeap?.24:.65);
    const progress=1-boss.bossJumpTime/Math.max(.01,boss.bossJumpTotal);
    boss.y=platforms[0].y-boss.h-Math.sin(progress*Math.PI)*boss.bossJumpHeight;
    boss.bossJumpTrailTimer-=dt;
    if(boss.bossJumpTrailTimer<=0){
      boss.bossJumpTrailTimer=.085;
      bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.8,boss.bossType,2,19);
    }
    if(boss.bossJumpTime===0) {
      const landing=boss.bossJumpKind;
      boss.bossJumpKind='';
      boss.y=platforms[0].y-boss.h;
      boss.grounded=true;
      boss.bossNaturalGroundPlatform=0;
      boss.vy=0;
      bossGroundSlam(boss,landing==='frost'?'frost':'titan',landing);
      bossSpawnLandingCracks(boss,landing);
      if(landing==='frost') bossFrostLandingStun();
      if(landing==='seismic') bossSeismicLandingStun();
      boss.bossAttackLabel=landing==='seismic'?'SEISMIC SLAM! DASH DISRUPTED!':
        landing==='shadow'?'SHADOW SLAM!':'FROST SHOCKWAVE!';
      boss.bossAttackLabelTimer=1.05;
    }
  } else if (boss.bossDashPrep>0) {
    // Volt, Frost and Eclipse telegraph their charge so players can dodge.
    boss.bossDashPrep=Math.max(0,boss.bossDashPrep-dt);
    boss.vx=0;
    if(boss.bossDashPrep===0) {
      const victim=bossTarget(boss);
      boss.bossDashDirection=(victim.x+victim.w/2 >= boss.x+boss.w/2)?1:-1;
      const style=BOSS_DASH_STYLE[boss.bossType]||BOSS_DASH_STYLE.volt;
      boss.bossDashTime=style.duration*(boss.bossPhase>=2?.87:1);
      boss.bossDashHitPlayers=[];
      boss.bossDashTrailTimer=0;
      boss.bossAttackLabel=style.name;
      boss.bossAttackLabelTimer=.7;
      bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.55,boss.bossType,12,65);
      playSynthSound('zap',.13);
    }
  } else if (boss.bossDashTime>0) {
    boss.bossDashTime=Math.max(0,boss.bossDashTime-dt);
    const style=BOSS_DASH_STYLE[boss.bossType]||BOSS_DASH_STYLE.volt;
    const dashSpeed=boss.bossPhase>=2?style.enraged:style.normal;
    boss.vx=boss.bossDashDirection*dashSpeed;
    bossDashDropField(boss,dt);
  } else if (boss.bossWindup>0) {
    boss.bossWindup=Math.max(0,boss.bossWindup-dt);
    // Windups no longer cause the boss to give up pursuit. Slower approach
    // preserves time to dodge the clearly telegraphed special attacks.
    boss.vx=bossPursuitVelocity(boss,target,def,slow,.48);
    if(boss.bossWindup===0) bossReleaseAttack(boss);
  } else {
    const dx=target.x+target.w/2-(boss.x+boss.w/2);
    // Every boss closes to melee range, including Frost and Eclipse.
    // Their projectiles remain usable at close range.
    // All other boss teachers now have a separate, cooldown-limited movement dash.
    // Titan retains its original charge attack. Never interrupt an attack windup.
    const canDash=boss.bossType!=='titan' && boss.bossType!=='frost' &&
      !bossIsRetreating(boss) && boss.bossDashCooldown<=0 &&
      Math.abs(dx)>240 && boss.bossAttackTimer>.6;
    if(canDash) {
      const style=BOSS_DASH_STYLE[boss.bossType]||BOSS_DASH_STYLE.volt;
      boss.bossDashPrep=style.prep*(boss.bossPhase>=2?.80:1);
      boss.bossDashCooldown=style.cooldown*(boss.bossPhase>=2?.77:1);
      boss.bossDashDirection=Math.sign(dx)||boss.facing;
      bossFXBurst(boss.x+boss.w/2,boss.y+boss.h*.5,boss.bossType,8,40);
      boss.vx=0;
      boss.bossAttackLabel=(BOSS_DASH_STYLE[boss.bossType]||BOSS_DASH_STYLE.volt).name+' INCOMING';
      boss.bossAttackLabelTimer=boss.bossDashPrep+.22;
    } else {
      boss.vx=bossPursuitVelocity(boss,target,def,slow);
      boss.bossAttackTimer-=dt;
    }
    if(boss.bossAttackTimer<=0 && !canDash && !boss.bossDamageWindowPending) {
      boss.bossWindup=boss.bossType==='titan'?.7:.52;
      if (boss.bossType==='titan' && boss.bossPhase===1 &&
          ((boss.bossTitanAttackCycle||0)+1)%2===0) {
        boss.bossAttackLabel='SEISMIC SLAM INCOMING — JUMP!';
        boss.bossAttackLabelTimer=boss.bossWindup;
      }
      boss.bossAttackTimer=def.shotEvery*(boss.bossPhase>=2?.68:1);
    }
  }
  boss.x=Math.max(10,Math.min(W-boss.w-10,boss.x+boss.vx*dt));
  if (boss.bossDashTime>0) bossDashContact(boss);
  if (boss.bossJumpTime <= 0) {
    // Flat arena: keep bosses on the main floor outside scripted jump moves.
    boss.y = platforms[0].y - boss.h;
    boss.grounded = true;
    boss.bossNaturalGroundPlatform = 0;
    boss.vy = 0;
  } else {
    // Special jump attacks still move the boss into the air.
    boss.grounded = false;
    boss.bossNaturalGroundPlatform = -1;
    boss.vy = 0;
  }
  boss.platform=boss.physicalPlatform=0;
}
function updateBossFight(dt) {
  updateBossVisualFX(dt);
  bossJumpLockP1=Math.max(0,bossJumpLockP1-dt);
  playerTwo.bossJumpLockRemaining=Math.max(0,(playerTwo.bossJumpLockRemaining||0)-dt);
  for(let i=bossIcePatches.length-1;i>=0;i--){
    bossIcePatches[i].life-=dt;
    if(bossIcePatches[i].life<=0)bossIcePatches.splice(i,1);
  }
  updateBossHealthCrates(dt);
  updateBossTitanFire(dt);
  updateBossTitanFlood(dt);
  bossFieldHitCooldownP1=Math.max(0,bossFieldHitCooldownP1-dt);
  playerTwo.bossFieldHitCooldown=Math.max(0,(playerTwo.bossFieldHitCooldown||0)-dt);
  bossFireTrailTickP1=Math.max(0,bossFireTrailTickP1-dt);
  playerTwo.bossFireTrailTick=Math.max(0,(playerTwo.bossFireTrailTick||0)-dt);
  updateBossDashFields(dt);
  bossSilenceP1=Math.max(0,bossSilenceP1-dt);
  playerTwo.bossSilenceRemaining=Math.max(0,(playerTwo.bossSilenceRemaining||0)-dt);
  bossDashLockP1=Math.max(0,bossDashLockP1-dt);
  playerTwo.bossDashLockRemaining=Math.max(0,(playerTwo.bossDashLockRemaining||0)-dt);
  bossPlayerVanishP1=Math.max(0,bossPlayerVanishP1-dt);
  playerTwo.bossVanishRemaining=Math.max(0,(playerTwo.bossVanishRemaining||0)-dt);
  bossSlowRemaining=Math.max(0,bossSlowRemaining-dt);
  playerTwo.bossSlowRemaining=Math.max(0,(playerTwo.bossSlowRemaining||0)-dt);
  bossFreezeP1=Math.max(0,bossFreezeP1-dt);
  playerTwo.bossFreezeRemaining=Math.max(0,(playerTwo.bossFreezeRemaining||0)-dt);
  for(let i=bossLightningStrikes.length-1;i>=0;i--){
    const bolt=bossLightningStrikes[i];
    if(bolt.timer>0){
      bolt.timer=Math.max(0,bolt.timer-dt);
      if(bolt.timer===0){
        bolt.flash=.25;
        bossFXBurst(bolt.x,platforms[0].y-20,'volt',19,125);
        for(const {id,p} of bossLivingPlayers()) {
          if(Math.abs(p.x+p.w/2-bolt.x)<bolt.radius+p.w/2)
            bossDamagePlayer(bolt.damage,bolt.slow||0,id,bolt.freeze||0,false,bolt.jam||0);
        }
        playSynthSound('zap',.23);
      }
    } else {bolt.flash-=dt;if(bolt.flash<=0)bossLightningStrikes.splice(i,1);}
  }
  for(let i=bossEclipsePulses.length-1;i>=0;i--){
    const pulse=bossEclipsePulses[i];
    if(pulse.timer>0){
      pulse.timer=Math.max(0,pulse.timer-dt);
      if(pulse.timer===0){
        pulse.flash=.4;
        bossFXBurst(pulse.x,pulse.y,'eclipse',22,160);
        for(const {id,p} of bossLivingPlayers()) {
          if(Math.abs(p.x+p.w/2-pulse.x)<pulse.radius+p.w/2)
            bossDamagePlayer(pulse.damage,0,id,pulse.freeze||0,false,pulse.jam||0);
        }
        playSynthSound('zap',.35);
      }
    } else {pulse.flash-=dt;if(pulse.flash<=0)bossEclipsePulses.splice(i,1);}
  }
  for(let i=bossAttackProjectiles.length-1;i>=0;i--){
    const p=bossAttackProjectiles[i];
    p.trail.push({x:p.x,y:p.y});
    if(p.trail.length>7)p.trail.shift();
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    // Snowflake projectiles freeze the floor into a slippery patch on impact.
    if(p.kind==='frost' && platforms[0] && p.y+p.r>=platforms[0].y && p.vy>0){
      bossMakeIce(p.x);bossFXBurst(p.x,platforms[0].y-8,'frost',8,50);
      bossAttackProjectiles.splice(i,1);continue;
    }
    if(p.life<=0||p.x< -30||p.x>W+30||p.y< -30||p.y>H+30){
      bossAttackProjectiles.splice(i,1);continue;
    }
    for (const {id,p:target} of bossLivingPlayers()) {
      if(p.x+p.r>target.x && p.x-p.r<target.x+target.w &&
         p.y+p.r>target.y && p.y-p.r<target.y+target.h){
        bossAttackProjectiles.splice(i,1);
        const eclipseStun = p.kind==='eclipse' ? bossEclipseStunSeconds() : 0;
        bossDamagePlayer(p.damage,eclipseStun?0:p.slow,id,
          eclipseStun||p.freeze||0,false,eclipseStun?0:p.jam||0,p.fromBossHelper===true);
        // Eclipse's enraged projectiles stun rather than lock jumping.
        if(p.kind==='electric') bossApplyJumpLock(id,2.25);
        if(p.kind==='eclipse' && !eclipseStun) bossApplyJumpLock(id,2.7);
        if(p.kind==='frost') bossMakeIce(target.x+target.w/2);
        break;
      }
    }
  }
  for(let i=bossGroundWaves.length-1;i>=0;i--){
    const w=bossGroundWaves[i];w.x+=w.vx*dt;w.life-=dt;
    if(w.life<=0||w.x< -30||w.x>W+30){bossGroundWaves.splice(i,1);continue;}
    // Waves travel across the arena's supporting surfaces. Standing on an
    // any grounded player must not gain immunity;
    // jumping into the air is the intended way to avoid the hit.
    if (!w.hitPlayers) w.hitPlayers=[];
    for (const {id,p:target} of bossLivingPlayers()) {
      if (w.hitPlayers.includes(id)) continue;
      if(target.grounded && w.x+w.r>target.x && w.x-w.r<target.x+target.w){
        w.hitPlayers.push(id);
        if (w.shadowLeap) {
          bossShadowLeapHit(id, w.damage);
        } else {
          if (w.dashLock) bossApplyDashLock(id, w.dashLock);
          bossDamagePlayer(w.damage,w.slow||0,id,w.freeze||0);
        }
        if (!coopActive()) {bossGroundWaves.splice(i,1);break;}
      }
    }
  }
  for(let i=bossWarningBursts.length-1;i>=0;i--){
    bossWarningBursts[i].life-=dt;
    if(bossWarningBursts[i].life<=0)bossWarningBursts.splice(i,1);
  }
}
function drawBossTeacher(boss) {
  // Merciless: 1 second visible, then 2 seconds entirely invisible.
  // Only the sprite is hidden; warnings, attacks, and the HP bar stay visible.
  if (boss.bossType==='eclipse' && boss.bossPhase===3 &&
      boss.bossMercilessClock%3 >= 1) return;
  const d=BOSS_TYPES[boss.bossType]||BOSS_TYPES.volt;
  const x=boss.x,y=boss.y,w=boss.w,h=boss.h;
  const t=gameplayNow()/1000;
  ctx.save();
  const rage=boss.bossPhase>=2;
  const rageColor=boss.bossType==='volt'?'#ffb500':boss.bossType==='frost'?'#2868d9':
    boss.bossType==='titan'?'#a82116':'#5613a4';
  const coatColor=rage?rageColor:d.color;
  ctx.shadowColor=rage?rageColor:d.color;
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : ((rage?29:17)+7*Math.sin(t*5));
  ctx.fillStyle='rgba(0,0,0,.33)';ctx.beginPath();ctx.ellipse(x+w/2,y+h+3,w*.64,12,0,0,Math.PI*2);ctx.fill();
  // Giant stylized teacher: boots, coat, head, arms and glowing eyes.
  ctx.fillStyle='#242032';ctx.fillRect(x+15,y+h-30,32,30);ctx.fillRect(x+w-47,y+h-30,32,30);
  ctx.fillStyle=coatColor;ctx.fillRect(x+10,y+56,w-20,h-82);
  ctx.fillStyle='#1d2037';ctx.fillRect(x+w*.38,y+61,w*.24,h-90);
  ctx.fillStyle=d.accent;ctx.fillRect(x+w*.46,y+65,w*.08,h-85);
  ctx.fillStyle=coatColor;ctx.fillRect(x-10,y+68,23,75);ctx.fillRect(x+w-13,y+68,23,75);
  ctx.fillStyle='#f2c3a6';ctx.fillRect(x+27,y+5,w-54,63);
  ctx.fillStyle='#22203b';ctx.fillRect(x+18,y-8,w-36,25);
  ctx.fillStyle='#ffffff';ctx.fillRect(x+38,y+30,15,8);ctx.fillRect(x+w-53,y+30,15,8);
  ctx.fillStyle=boss.bossPhase>=2?'#ff3b5d':d.color;
  ctx.fillRect(x+43,y+31,8,7);ctx.fillRect(x+w-51,y+31,8,7);
  ctx.fillStyle='#1e1630';ctx.fillRect(x+46,y+52,w-92,5);
  if(boss.bossType==='volt'||boss.bossType==='eclipse'){
    ctx.strokeStyle=d.accent;ctx.lineWidth=4;ctx.beginPath();
    ctx.moveTo(x+w/2,y-14);ctx.lineTo(x+w/2-15,y-37);
    ctx.lineTo(x+w/2+8,y-32);ctx.lineTo(x+w/2+22,y-53);ctx.stroke();
  }else if(boss.bossType==='frost'){
    ctx.strokeStyle='#d7faff';ctx.lineWidth=5;
    for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(x+23+i*35,y-6);ctx.lineTo(x+29+i*35,y-32);ctx.stroke();}
  }else{
    ctx.fillStyle='#ffce65';ctx.fillRect(x+24,y-20,w-48,16);
    ctx.fillRect(x+35,y-34,w-70,17);
  }
  if(rage){
    // Different second forms: storm crown, glacial armor, molten spikes, void mantle.
    ctx.lineWidth=5;
    if(boss.bossType==='volt'){
      ctx.strokeStyle='#fff55e';
      for(let i=0;i<4;i++){
        const sx=x+18+i*28;
        ctx.beginPath();ctx.moveTo(sx,y+78);ctx.lineTo(sx+10,y+100);
        ctx.lineTo(sx-2,y+117);ctx.stroke();
      }
    } else if(boss.bossType==='frost'){
      ctx.fillStyle='#c5ffff';
      for(let i=0;i<4;i++){
        const sx=x+10+i*29;
        ctx.beginPath();ctx.moveTo(sx,y+72);ctx.lineTo(sx+14,y+47);
        ctx.lineTo(sx+27,y+72);ctx.fill();
      }
      ctx.fillStyle='#68dcff';ctx.fillRect(x+20,y+110,w-40,8);
    } else if(boss.bossType==='titan'){
      ctx.fillStyle='#ffdc65';
      for(let i=0;i<5;i++){
        const sx=x+8+i*25;
        ctx.beginPath();ctx.moveTo(sx,y+70);ctx.lineTo(sx+10,y+43);
        ctx.lineTo(sx+20,y+70);ctx.fill();
      }
      ctx.strokeStyle='#ff672b';ctx.beginPath();ctx.moveTo(x+25,y+108);
      ctx.lineTo(x+53,y+123);ctx.lineTo(x+83,y+98);ctx.stroke();
    } else {
      ctx.fillStyle='#271044';ctx.fillRect(x-20,y+82,28,75);
      ctx.fillRect(x+w-8,y+82,28,75);
      ctx.strokeStyle='#d66cff';ctx.beginPath();ctx.arc(x+w/2,y+28,46,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='#111';ctx.beginPath();ctx.arc(x+w/2,y+28,28,0,Math.PI*2);ctx.fill();
    }
  }
  if(boss.bossTeleportTimer>0){
    ctx.save();
    const pulse=.35+.22*Math.sin(t*19);
    ctx.globalAlpha=pulse;
    ctx.strokeStyle='#fff2a1';ctx.lineWidth=5;
    ctx.setLineDash([9,7]);
    ctx.strokeRect(x-12,y-14,w+24,h+27);
    ctx.setLineDash([]);
    ctx.restore();
  }
  if(boss.bossDashPrep>0){
    // Readable charge warning: flashing arrow points in the intended dash direction.
    ctx.save();
    ctx.globalAlpha=.5+.4*Math.abs(Math.sin(t*16));
    ctx.strokeStyle=d.accent;ctx.fillStyle=d.accent;ctx.lineWidth=5;
    const dir=boss.bossDashDirection||boss.facing;
    const sx=x+w/2+dir*(w/2+18), sy=y+h*.57;
    ctx.beginPath();ctx.moveTo(sx-dir*26,sy);ctx.lineTo(sx+dir*24,sy);
    ctx.lineTo(sx+dir*9,sy-13);ctx.moveTo(sx+dir*24,sy);
    ctx.lineTo(sx+dir*9,sy+13);ctx.stroke();
    ctx.restore();
  }
  if(boss.bossDashTime>0){
    ctx.save();
    ctx.globalAlpha=.30;
    ctx.fillStyle=d.accent;
    for(let k=1;k<=3;k++)ctx.fillRect(x-boss.bossDashDirection*k*21,y+64,w*.65,h*.46);
    ctx.restore();
  }
  if(boss.bossWindowState==='attack' && !boss.grounded){
    // Harmless evasive hop: soft trailing arcs, no ground-slam warning.
    ctx.save();
    ctx.strokeStyle=d.accent;ctx.lineWidth=2.5;
    ctx.globalAlpha=.25+.2*Math.sin(t*13)**2;
    ctx.beginPath();ctx.arc(x+w/2,y+h*.68,w*.52,Math.PI*.15,Math.PI*.85);ctx.stroke();
    ctx.restore();
  }
  if(boss.bossJumpTime>0){
    // Animated landing reticle and trailing ribbons clearly signal the leap.
    const prog=1-boss.bossJumpTime/Math.max(.01,boss.bossJumpTotal);
    const floorY=platforms[0].y-5;
    ctx.save();
    ctx.globalAlpha=.35+.35*Math.abs(Math.sin(t*9));
    ctx.strokeStyle=boss.bossType==='titan'?'#ff9b48':d.accent;
    ctx.lineWidth=4;ctx.setLineDash([10,8]);
    ctx.beginPath();ctx.ellipse(x+w/2,floorY,60+18*Math.sin(prog*Math.PI),12,0,0,Math.PI*2);ctx.stroke();
    ctx.setLineDash([]);ctx.globalAlpha=.5;
    ctx.beginPath();ctx.moveTo(x+w*.28,y+h*.8);ctx.lineTo(x+w*.15,y+h+26);ctx.moveTo(x+w*.72,y+h*.8);ctx.lineTo(x+w*.85,y+h+26);ctx.stroke();
    ctx.restore();
  }
  if(boss.bossWindup>0){
    // Two concentric rotating charge rings, distinct from the attack itself.
    const frac=Math.min(1,boss.bossWindup/.75);
    ctx.save();ctx.globalAlpha=.4+.35*Math.sin(t*19)**2;
    ctx.strokeStyle=d.accent;ctx.lineWidth=3;
    for(let k=0;k<2;k++){
      const rr=w*(.65+k*.22)+(1-frac)*10;
      ctx.beginPath();ctx.arc(x+w/2,y+h*.43,rr,t*(k? -2:2),t*(k?-2:2)+Math.PI*1.35);ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle=d.accent;ctx.lineWidth=5;ctx.globalAlpha=.65+.3*Math.sin(t*22);
    ctx.beginPath();ctx.arc(x+w/2,y+h*.43,w*.69,0,Math.PI*2);ctx.stroke();
  }
  if(rage){
    ctx.strokeStyle=coatColor;ctx.lineWidth=4;ctx.strokeRect(x-4,y-7,w+8,h+11);
    ctx.globalAlpha=.12+.07*Math.sin(t*13);
    ctx.fillStyle=coatColor;ctx.fillRect(x-9,y-13,w+18,h+21);
  }
  // HIGH-VISIBILITY PHASE SHIELD — rendered above the boss sprite.
  // Visual only: bossCanTakeDamage remains the sole damage-immunity check.
  // All shield artwork disappears instantly when the damage window opens.
  if(boss.bossWindowState==='guard') {
    const shieldColor = boss.bossType==='volt' ? '#ffe55b' :
      boss.bossType==='frost' ? '#78edff' :
      boss.bossType==='titan' ? '#ff9360' : '#c995ff';
    const cx=x+w*.5, cy=y+h*.48;
    const rx=w*.97, ry=h*.84;
    const pulse=.5+.5*Math.sin(t*5.4);
    ctx.save();
    // Broad, clearly visible transparent bubble with faceted inner panels.
    ctx.fillStyle=shieldColor;
    ctx.globalAlpha=.19+pulse*.09;
    ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=.10+pulse*.08;
    for(let i=0;i<5;i++) {
      const a=i*Math.PI*2/5+t*.12;
      ctx.beginPath();
      ctx.moveTo(cx,cy);
      ctx.lineTo(cx+Math.cos(a)*rx*.94,cy+Math.sin(a)*ry*.94);
      ctx.lineTo(cx+Math.cos(a+.65)*rx*.94,cy+Math.sin(a+.65)*ry*.94);
      ctx.closePath();ctx.fill();
    }
    // Dark under-stroke ensures the shield remains visible on bright maps.
    ctx.shadowBlur=0;
    ctx.globalAlpha=.96;
    ctx.strokeStyle='#080c24';ctx.lineWidth=17;
    ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.stroke();
    // Strong colored outline with a white highlight, even in Performance Mode.
    ctx.shadowColor=shieldColor;
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (performanceMode ? 9 : 25);
    ctx.strokeStyle=shieldColor;ctx.lineWidth=12+pulse*2;
    ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.stroke();
    ctx.shadowBlur=0;
    ctx.strokeStyle='#ffffff';ctx.globalAlpha=.92;
    ctx.lineWidth=3.5;
    ctx.beginPath();ctx.ellipse(cx,cy,rx-2,ry-2,0,0,Math.PI*2);ctx.stroke();
    // Secondary ring makes the bubble read as an active barrier, not an aura.
    ctx.globalAlpha=.65+pulse*.25;
    ctx.strokeStyle=shieldColor;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(cx,cy,rx-14,ry-14,0,0,Math.PI*2);ctx.stroke();
    if(!performanceMode) {
      // Animated shield nodes orbit the rim; no particles are allocated.
      for(let i=0;i<8;i++) {
        const a=t*.62+i*Math.PI/4;
        const px=cx+Math.cos(a)*rx, py=cy+Math.sin(a)*ry;
        ctx.globalAlpha=.75+.25*Math.sin(t*5+i)**2;
        ctx.fillStyle='#ffffff';ctx.strokeStyle=shieldColor;
        ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(px,py,5.2,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
    }
    // Readable status label directly above the boss, not only in the HUD.
    const labelY=y-ry+h*.48-30;
    const labelWidth=132;
    ctx.globalAlpha=1;
    ctx.fillStyle='rgba(5,9,25,.95)';
    ctx.fillRect(cx-labelWidth/2,labelY-14,labelWidth,29);
    ctx.strokeStyle=shieldColor;ctx.lineWidth=3;
    ctx.strokeRect(cx-labelWidth/2,labelY-14,labelWidth,29);
    ctx.shadowBlur=0;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 15px monospace';ctx.fillStyle='#ffffff';
    ctx.fillText('SHIELDED',cx,labelY+1);
    ctx.restore();
  }
  if(boss.bossPhaseFlash>0){
    ctx.globalAlpha=.45*Math.min(1,boss.bossPhaseFlash);
    ctx.strokeStyle='#fff';ctx.lineWidth=9;
    ctx.beginPath();ctx.arc(x+w/2,y+h/2,105+35*Math.sin(t*15),0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
// Boss Fight projectile artwork. All paths are drawn in local coordinates,
// so left/right aiming and both-player combat behave identically.
function drawThemedBossProjectile(p) {
  const now=starlightRenderNowMs*.001;
  const angle=Math.atan2(p.vy,p.vx);
  ctx.save();
  ctx.lineCap='round';ctx.lineJoin='round';
  if(p.kind==='static') {
    // Cyan electrified containment ring identifies Volt's movement slow.
    for(let i=0;i<p.trail.length;i++) {
      const q=p.trail[i];
      ctx.globalAlpha=(i+1)/p.trail.length*.32;
      ctx.fillStyle='#8dfff0';
      ctx.beginPath();ctx.arc(q.x,q.y,2.6,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.translate(p.x,p.y);ctx.rotate(now*2.7);
    ctx.strokeStyle='#9cfff3';ctx.shadowColor='#48f9e6';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (15);
    ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,p.r,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#e6fffb';ctx.lineWidth=1.8;
    for(let a=0;a<4;a++) {
      const theta=a*Math.PI/2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(theta)*(p.r-5),Math.sin(theta)*(p.r-5));
      ctx.lineTo(Math.cos(theta)*(p.r+5),Math.sin(theta)*(p.r+5));
      ctx.stroke();
    }
    ctx.fillStyle='#d4fff8';
    ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fill();
  } else if(p.kind==='frost') {
    // Six-armed, rotating snowflake with split crystalline branches.
    for(let i=0;i<p.trail.length;i++){
      const q=p.trail[i];
      ctx.globalAlpha=(i+1)/p.trail.length*.25;
      ctx.fillStyle='#93f4ff';
      ctx.beginPath();ctx.arc(q.x,q.y,2.1,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.translate(p.x,p.y);ctx.rotate(now*1.9);
    ctx.shadowColor='#65eaff';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (17);
    ctx.strokeStyle='#e8ffff';ctx.lineWidth=2.6;
    const r=p.r*1.14;
    for(let arm=0;arm<6;arm++){
      ctx.save();ctx.rotate(arm*Math.PI/3);
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(r,0);
      ctx.moveTo(r*.54,0);ctx.lineTo(r*.35,-r*.22);
      ctx.moveTo(r*.54,0);ctx.lineTo(r*.35,r*.22);
      ctx.moveTo(r*.82,0);ctx.lineTo(r*.65,-r*.16);
      ctx.moveTo(r*.82,0);ctx.lineTo(r*.65,r*.16);
      ctx.stroke();ctx.restore();
    }
    ctx.fillStyle='#a3f8ff';ctx.beginPath();ctx.arc(0,0,3.5,0,Math.PI*2);ctx.fill();
  } else if(p.kind==='electric') {
    // An animated, branching yellow lightning bolt pointing along its flight.
    ctx.strokeStyle='#ffd84d';ctx.shadowColor='#ffe83b';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (17);
    ctx.lineWidth=3.2;
    ctx.beginPath();
    for(let i=0;i<p.trail.length;i++){
      const q=p.trail[i], jitter=Math.sin(now*31+i*7.9)*3.5;
      if(i===0)ctx.moveTo(q.x+Math.sin(angle)*jitter,q.y-Math.cos(angle)*jitter);
      else ctx.lineTo(q.x+Math.sin(angle)*jitter,q.y-Math.cos(angle)*jitter);
    }
    ctx.lineTo(p.x,p.y);ctx.stroke();
    ctx.translate(p.x,p.y);ctx.rotate(angle);
    const r=p.r;
    ctx.fillStyle='#fff4a1';ctx.strokeStyle='#fffde3';ctx.lineWidth=1.3;
    ctx.beginPath();ctx.moveTo(-r*.9,-r*.65);
    ctx.lineTo(r*.05,-r*.22);ctx.lineTo(-r*.15,-r*.05);
    ctx.lineTo(r*.92,r*.77);ctx.lineTo(r*.24,r*.03);
    ctx.lineTo(r*.52,-r*.06);ctx.closePath();ctx.fill();ctx.stroke();
    for(const side of [-1,1]){
      ctx.strokeStyle='#fff3a2';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(-r*.2,0);
      ctx.lineTo(-r*.65,side*r*.8);
      ctx.lineTo(-r*.3,side*r*1.15);ctx.stroke();
    }
  } else if(p.kind==='eclipse') {
    // Violet void shard with orbiting fragments and a hollow dark core.
    for(let i=0;i<p.trail.length;i++){
      const q=p.trail[i];ctx.globalAlpha=(i+1)/p.trail.length*.22;
      ctx.fillStyle='#bb70f8';ctx.beginPath();ctx.arc(q.x,q.y,3,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.translate(p.x,p.y);ctx.rotate(now*2.3);
    ctx.shadowColor='#c369ff';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (19);
    ctx.fillStyle='#b675ff';ctx.strokeStyle='#f1c3ff';ctx.lineWidth=1.8;
    const r=p.r*1.13;
    ctx.beginPath();
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, rad=i%2?r*.69:r*1.23;
      if(!i)ctx.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);
      else ctx.lineTo(Math.cos(a)*rad,Math.sin(a)*rad);
    }
    ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#1c092f';ctx.beginPath();ctx.arc(0,0,r*.47,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#fff1ff';ctx.lineWidth=1.3;
    ctx.beginPath();ctx.arc(0,0,r*.47,-.9,1.9);ctx.stroke();
  } else {
    // Fallback for future boss types.
    ctx.fillStyle='#fff0a5';ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (15);
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

function drawBossFightEffects(){
  const boss=teachers.find(t=>t.bossType&&t.hp>0);
  if(!boss)return;
  const d=BOSS_TYPES[boss.bossType]||BOSS_TYPES.volt;
  ctx.save();
  // Prominent boss HP bar, plus an enraged phase indicator.
  ctx.fillStyle='rgba(7,8,22,.86)';ctx.fillRect(W/2-330,14,660,67);
  ctx.strokeStyle=d.color;ctx.lineWidth=2;ctx.strokeRect(W/2-330,14,660,67);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 19px monospace';
  const merciless=boss.bossType==='eclipse' && boss.bossPhase===3;
  const mercilessHidden=merciless && boss.bossMercilessClock%3>=1;
  ctx.fillStyle=merciless?'#ff7aff':d.accent;
  ctx.fillText(d.name+(merciless?'  ☠ MERCILESS':boss.bossPhase===2?'  ★ ENRAGED':''),W/2,31);
  ctx.fillStyle='#31182b';ctx.fillRect(W/2-304,47,608,17);
  ctx.fillStyle=merciless?'#db55fa':boss.bossPhase===2?'#ff536c':d.color;
  ctx.fillRect(W/2-304,47,608*Math.max(0,boss.hp/boss.maxHp),17);
  ctx.strokeStyle='#fff';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(W/2,46);ctx.lineTo(W/2,65);ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='bold 12px monospace';
  ctx.fillText(Math.ceil(boss.hp)+' / '+boss.maxHp+' HP',W/2,55);
  const damageOpen=boss.bossWindowState==='attack';
  ctx.font='bold 11px monospace';
  const damageCap = boss.maxHp * bossDamageCapFraction(boss);
  const damageSpent = Math.max(0, boss.bossWindowDamageDealt || 0);
  const damageCapped = damageOpen && damageSpent >= damageCap - 1e-7;
  ctx.fillStyle=damageCapped?'#ffd08a':damageOpen?'#a7ffbd':'#9ddfff';
  ctx.fillText(damageCapped
    ? Math.round(bossDamageCapFraction(boss)*100)+'% DAMAGE LIMIT REACHED — WAIT FOR NEXT OPENING'
    : damageOpen
      ? 'SHIELD DOWN — '+Math.ceil(Math.max(0,damageCap-damageSpent))+' DAMAGE LEFT  '+formatGameStat(Math.max(0,boss.bossWindowRemaining||0))+'s'
      : 'SHIELDED — '+(boss.bossGuardAttacksRemaining||0)+' ATTACKS UNTIL OPEN',W/2,74);
  if(merciless) {
    ctx.font='bold 12px monospace';
    ctx.fillStyle=mercilessHidden?'#f4b2ff':'#a5ffef';
    const remaining=mercilessHidden?3-boss.bossMercilessClock%3:1-boss.bossMercilessClock%3;
    ctx.fillText((mercilessHidden?'INVISIBLE':'VISIBLE')+' · '+formatGameStat(remaining)+'s',W/2,98);
  }
  if(boss.bossAttackLabelTimer>0){
    ctx.fillStyle=boss.bossType==='frost'?'#bafaff':'#fff2b0';
    ctx.font='bold 18px monospace';
    ctx.fillText(boss.bossAttackLabel,W/2,121);
  }
  // Volt teleport: bright destination silhouette is visible for the entire
  // windup, giving players time to reposition before the boss materializes.
  if(boss.bossType==='volt' && boss.bossTeleportTimer>0){
    const tx=boss.bossTeleportX,ty=platforms[0].y-boss.h;
    ctx.save();
    const pulse=.48+.22*Math.sin(gameplayNow()*.019);
    ctx.globalAlpha=pulse;ctx.strokeStyle='#fff09a';ctx.lineWidth=4;
    ctx.shadowColor='#ffe65a';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (18);
    ctx.setLineDash([12,7]);ctx.strokeRect(tx,ty,boss.w,boss.h);
    ctx.setLineDash([]);
    ctx.beginPath();ctx.ellipse(tx+boss.w/2,platforms[0].y-3,boss.w*.65,12,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#fff7c5';ctx.font='bold 13px monospace';
    ctx.textAlign='center';ctx.fillText('TELEPORT',tx+boss.w/2,ty-15);
    ctx.restore();
  }
  // Titan's reduced-coverage lava surge. Safe zones are drawn as cool dark floor
  // gaps and glowing green boundaries; flashing orange previews the danger.
  if(bossTitanFlood && platforms[0]) {
    const flood=bossTitanFlood, floorY=platforms[0].y;
    const warning=flood.warning>0;
    const t=gameplayNow()/1000;
    const alpha=warning?.20+.14*Math.sin(t*13):Math.min(.95,.68+flood.life*.05);
    ctx.save();
    ctx.globalAlpha=Math.max(.08,alpha);
    ctx.fillStyle=warning?'#ff8c34':'#e5360b';
    ctx.shadowColor='#ff4912';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (warning?8:23);
    ctx.fillRect(0,floorY-12,W,15);
    ctx.fillStyle=warning?'#e78b33':'#b92a13';
    ctx.fillRect(0,floorY+3,W,Math.max(0,H-floorY-3));
    ctx.shadowBlur=0;
    ctx.globalAlpha=1;
    for(const island of flood.safe) {
      const left=Math.max(0,island.x-island.r),right=Math.min(W,island.x+island.r);
      ctx.fillStyle=warning?'#244f40':'#183f35';
      // Cover the full floor depth: safe ground must not look like lava.
      ctx.fillRect(left,floorY-13,right-left,Math.max(17,H-floorY+13));
      ctx.fillStyle=warning?'#b9ffb5':'#7dffd0';
      ctx.shadowColor='#8dffb2';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (14);
      ctx.fillRect(left,floorY-15,right-left,4);
      ctx.shadowBlur=0;
      ctx.textAlign='center';ctx.font='bold 13px monospace';
      ctx.fillStyle='#eaffdf';ctx.fillText('SAFE',island.x,floorY-26);
    }
    if(warning){
      ctx.textAlign='center';ctx.font='bold 20px monospace';
      ctx.fillStyle='#ffdc85';
      ctx.fillText('LAVA IN '+formatGameStat(flood.warning)+'s — FIND GREEN GROUND!',W/2,131);
    }
    ctx.restore();
  }
  // Volcanic fireballs mark their landing spots; scorched floor is dangerous
  // only while grounded, so jumping is a reliable counter.
  for(const b of bossTitanFireballs){
    ctx.save();
    const floor=platforms[0];
    if(floor){
      ctx.strokeStyle='#ffae53';ctx.lineWidth=3;
      ctx.globalAlpha=.45+.22*Math.sin(gameplayNow()/90);
      ctx.beginPath();ctx.ellipse(b.targetX,floor.y-5,62,9,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.strokeStyle='#ff863d';ctx.lineWidth=5;
    ctx.beginPath();
    for(let i=0;i<b.trail.length;i++){
      const q=b.trail[i];if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);
    }
    ctx.lineTo(b.x,b.y);ctx.stroke();
    // Molten fireball: tapered flame tongue with a bright, pulsing ember core.
    ctx.translate(b.x,b.y);
    ctx.rotate(Math.atan2(b.vy,b.vx)+Math.PI/2);
    const flicker=1+.10*Math.sin(gameplayNow()*.027+b.x*.13);
    ctx.shadowColor='#ff6b23';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (22);
    ctx.fillStyle='#ff5d1e';ctx.beginPath();
    ctx.moveTo(0,-b.r*1.65*flicker);
    ctx.bezierCurveTo(-b.r*.35,-b.r*.65,-b.r*1.08,-b.r*.35,-b.r*.88,b.r*.48);
    ctx.quadraticCurveTo(0,b.r*1.3,b.r*.88,b.r*.48);
    ctx.bezierCurveTo(b.r*1.06,-b.r*.28,b.r*.28,-b.r*.8,0,-b.r*1.65*flicker);
    ctx.fill();
    ctx.fillStyle='#ffb333';ctx.beginPath();ctx.ellipse(0,0,b.r*.68,b.r*.84,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff4aa';ctx.beginPath();ctx.ellipse(0,b.r*.10,b.r*.32,b.r*.47,0,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  for(const pool of bossTitanLava){
    ctx.save();
    ctx.globalAlpha=Math.min(.88,pool.life*1.3);
    ctx.shadowColor='#ff571c';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (22);
    ctx.fillStyle='#a92916';
    ctx.beginPath();ctx.ellipse(pool.x,pool.y,pool.r,11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#ff7d21';
    ctx.beginPath();ctx.ellipse(pool.x,pool.y-1,pool.r*.82,6,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#ffd16a';ctx.lineWidth=2;ctx.stroke();
    ctx.restore();
  }
  // Frost projectiles create temporary slippery ice. Visible cyan cracks and shimmer.
  for(const ice of bossIcePatches){
    const y=platforms[0].y-4;
    ctx.save();ctx.globalAlpha=Math.min(.8,ice.life*.45);
    ctx.fillStyle='#78dcff';ctx.shadowColor='#c8faff';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12);
    ctx.beginPath();ctx.ellipse(ice.x,y,ice.r,7,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#e8ffff';ctx.lineWidth=2;ctx.shadowBlur=0;
    for(let j=-2;j<=2;j++){
      ctx.beginPath();ctx.moveTo(ice.x+j*20,y);
      ctx.lineTo(ice.x+j*20+9,y-6-(j%2)*3);ctx.stroke();
    }
    ctx.restore();
  }
  // Distinct icy floors and molten footprints left by slow/heavy boss dashes.
  for(const f of bossDashFields){
    ctx.save();
    ctx.globalAlpha=Math.min(.7, f.life*.3);
    ctx.fillStyle=f.kind==='ice'?'#65e9ff':'#ff6536';
    ctx.strokeStyle=f.kind==='ice'?'#d8fcff':'#ffd47a';
    ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (15);
    ctx.beginPath();ctx.ellipse(f.x,f.y,f.r,10,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.restore();
  }
  // Clear, short jump-lock countdowns for electric and void projectile hits.
  for(const {id,p,lock} of [
    {id:1,p:student,lock:bossJumpLockP1},
    ...(coopActive()?[{id:2,p:playerTwo,lock:playerTwo.bossJumpLockRemaining||0}]:[])
  ]){
    if(lock<=0 || bossPlayerInvisible(id))continue;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='bottom';
    ctx.font='bold 13px monospace';ctx.shadowColor='#000';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5);
    ctx.fillStyle=boss.bossType==='eclipse'?'#e1a6ff':'#fff1a2';
    ctx.fillText('JUMP JAM '+formatGameStat(lock)+'s',p.x+p.w/2,p.y-62);
    ctx.restore();
  }
  // Distinct projectile silhouettes for each boss, not generic glowing orbs.
  // Visual-only: hitboxes, projectile speed, damage and status effects are unchanged.
  // Adaptive artwork also applies to dense boss barrages.
  const denseBossArt=bossAttackProjectiles.length>(multiplayerActive()&&performanceMode?12:30);
  for(const p of bossAttackProjectiles){
    if(p.x+p.r*4<0||p.x-p.r*4>W||p.y+p.r*4<0||p.y-p.r*4>H)continue;
    if(denseBossArt)drawDenseBossProjectile(p);
    else drawThemedBossProjectile(p);
  }

  // Glowing, branching ground fractures expand out from every boss jump landing.
  drawBossLandingCracks();
  for(const w of bossGroundWaves){
    // Echo the travelling shockwave on each platform it crosses, so elevated
    // players can see the same hazard that the grounded collision test uses.
    for(const surface of platforms){
      if(w.x+w.r<surface.x || w.x-w.r>surface.x+surface.w)continue;
      const waveY=surface.y-15;
      ctx.save();
      ctx.globalAlpha=.27+.18*Math.sin(gameplayNow()/85);
      ctx.strokeStyle=w.kind==='frost'?'#a4f8ff':w.kind==='volt'?'#ffe55a':'#ffad68';
      ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(w.x,waveY,Math.max(0,w.r+12),Math.PI,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=1;
      ctx.fillStyle=w.kind==='frost'?'#a4f8ff':w.kind==='volt'?'#ffe55a':'#ffad68';
      ctx.shadowColor=w.kind==='frost'?'#2bd9ff':w.kind==='volt'?'#fff244':'#ff683f';
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (20);
      ctx.beginPath();ctx.arc(w.x,waveY,w.r,Math.PI,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;
      const floorY=surface.y-2;
      ctx.strokeStyle=w.kind==='frost'?'#d6ffff':w.kind==='volt'?'#fff5a2':'#ffd7a0';
      ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (9);ctx.lineWidth=2.5;
      for(const dir of [-1,1]) {
        ctx.beginPath();ctx.moveTo(w.x,floorY);
        ctx.lineTo(w.x+dir*16,floorY-6);
        ctx.lineTo(w.x+dir*32,floorY+2);
        ctx.lineTo(w.x+dir*43,floorY-5);ctx.stroke();
      }
      ctx.restore();
    }
  }
  for(const bolt of bossLightningStrikes){
    const height=platforms[0].y;
    if(bolt.timer>0){
      ctx.globalAlpha=.35+.3*Math.sin(gameplayNow()/65);
      ctx.fillStyle='#ffe15a';ctx.fillRect(bolt.x-bolt.radius,height-7,bolt.radius*2,7);
      ctx.strokeStyle='#ffe15a';ctx.lineWidth=2;ctx.setLineDash([7,5]);
      ctx.beginPath();ctx.moveTo(bolt.x,0);ctx.lineTo(bolt.x,height);ctx.stroke();ctx.setLineDash([]);
    } else {
      ctx.globalAlpha=Math.max(0,bolt.flash/.25);
      ctx.strokeStyle='#ffffa3';ctx.shadowColor='#fff244';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (25);ctx.lineWidth=15;
      ctx.beginPath();ctx.moveTo(bolt.x-8,0);ctx.lineTo(bolt.x+12,height*.35);
      ctx.lineTo(bolt.x-10,height*.65);ctx.lineTo(bolt.x,height);ctx.stroke();ctx.shadowBlur=0;
    }
    ctx.globalAlpha=1;
  }
  for(const pulse of bossEclipsePulses){
    ctx.globalAlpha=pulse.timer>0?.25+.18*Math.sin(gameplayNow()/95):
      Math.max(0,pulse.flash/.4)*.75;
    ctx.fillStyle='#9d46f8';ctx.beginPath();ctx.arc(pulse.x,pulse.y,
      pulse.radius,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#e8a6ff';ctx.lineWidth=5;ctx.stroke();ctx.globalAlpha=1;
  }
  drawBossVisualFX();
  for(const b of bossWarningBursts){
    // Warning bursts can have different lifetimes (Merciless uses 0.65s).
    // Clamp animation progress so canvas.arc never receives a negative radius.
    const total=Math.max(.001,b.maxLife||.45);
    const progress=Math.max(0,Math.min(1,1-b.life/total));
    const alpha=Math.max(0,Math.min(1,b.life/total));
    ctx.strokeStyle='rgba(255,189,87,'+alpha+')';ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(b.x,b.y,90*progress,Math.PI,Math.PI*2);ctx.stroke();
  }
  for (const {p,slow,id} of [
    {p:student,slow:bossSlowRemaining,id:1},
    ...(coopActive() ? [{p:playerTwo,slow:playerTwo.bossSlowRemaining||0,id:2}] : [])
  ]) {
    if(slow<=0 || bossPlayerInvisible(id)) continue;
    ctx.fillStyle='rgba(89,201,255,.12)';ctx.fillRect(p.x-5,p.y-5,p.w+10,p.h+10);
    ctx.fillStyle='#bdf7ff';ctx.font='bold 14px monospace';
    ctx.fillText('SLOWED '+formatGameStat(slow)+'s',p.x+p.w/2,p.y-54);
  }
  for(const {p,silence,id} of [
    {p:student,silence:bossSilenceP1,id:1},
    ...(coopActive()?[{p:playerTwo,silence:playerTwo.bossSilenceRemaining||0,id:2}]:[])
  ]) {
    if(silence<=0 || bossPlayerInvisible(id)) continue;
    ctx.fillStyle='rgba(163,70,240,.18)';ctx.fillRect(p.x-7,p.y-7,p.w+14,p.h+14);
    ctx.fillStyle='#e8b5ff';ctx.font='bold 14px monospace';
    ctx.fillText('WEAPONS JAMMED '+formatGameStat(silence)+'s',p.x+p.w/2,p.y-94);
  }
  for(const {p,id,lock} of [
    {p:student,id:1,lock:bossDashLockP1},
    ...(coopActive()?[{p:playerTwo,id:2,lock:playerTwo.bossDashLockRemaining||0}]:[])
  ]) {
    if(lock<=0 || bossPlayerInvisible(id)) continue;
    ctx.fillStyle='#ffb65d';ctx.font='bold 14px monospace';
    ctx.textAlign='center';
    ctx.fillText('DASH DISABLED '+formatGameStat(lock)+'s',p.x+p.w/2,p.y-112);
  }
  for(const {p,freeze,id} of [
    {p:student,freeze:bossFreezeP1,id:1},
    ...(coopActive()?[{p:playerTwo,freeze:playerTwo.bossFreezeRemaining||0,id:2}]:[])
  ]){
    if(freeze<=0 || bossPlayerInvisible(id))continue;
    ctx.fillStyle='rgba(150,220,255,.26)';ctx.fillRect(p.x-8,p.y-8,p.w+16,p.h+16);
    ctx.strokeStyle='#dcffff';ctx.lineWidth=3;ctx.strokeRect(p.x-8,p.y-8,p.w+16,p.h+16);
    ctx.fillStyle='#e6ffff';ctx.font='bold 15px monospace';
    ctx.fillText('FROZEN '+formatGameStat(freeze)+'s',p.x+p.w/2,p.y-70);
  }
  ctx.restore();
}
function finishBossFight(){
  if(!running || !bossModeActive())return;
  running=false;
  if(typeof extrasHideUI==='function')extrasHideUI();
  bossFightStarted=false;
  stopAllBackgroundMusic();
  playSynthSound('zap',.45);
  savePlayerStats();
  mainMenuButton.classList.remove('show');
  hud.style.display='none';
  gameOverTitle.textContent='BOSS DEFEATED!';
  gameOverSubtitle.textContent=(BOSS_TYPES[selectedBossType]||BOSS_TYPES.volt).name+
    ' HAS BEEN DEFEATED!';
  finalBestLine.style.display='none';
  finalSurvivalKills.style.display='none';
  finalScore.textContent=formatSurvivalTime(gameTime);
  gameOver.classList.remove('hidden');
}

/* ============================================================
   GAME START / END
============================================================ */

function startClassicGame() {
  currentGameMode = "classic";
  startGame();
}

function startSurvivalGame() {
  currentGameMode = "survival";
  startGame();
}

function startGame() {
  if (setupPlayerCount === 2 && window.__twoPlayerInputBlocked?.()) {
    setupPlayerCount = 1;
    showGameSetupStep('players');
    return;
  }
  closeRunPause(false);
  if (typeof tutorialMustFinishAll === 'function' && tutorialMustFinishAll()) {
    if (!tutorial.active) showControlsTutorial(true);
    return;
  }

  if(expansionSoundtrack!=='spectrum')stopCalmMenuMusic();
  expansionStopSoundtrack();
  document.body.classList.toggle(
    "survivalModeActive",
    survivalModeActive()
  );
  document.body.classList.toggle("weaponLabMode", expansionMode === "lab");

  /*
   * The Merciless challenge requires surviving all five teachers for a
   * continuous minute in one run. Starting/restarting a run resets unfinished
   * progress for that specific quest, but never removes a completed reward.
   */
  if (expansionMode !== "lab") {
    ensureDailyQuests();
    for (const id of dailyQuestState.selected) {
      const quest = questById(id);
      if (quest && quest.type === "surviveFive" &&
          !dailyQuestState.rewarded[id] &&
          Number(dailyQuestState.progress[id] || 0) < quest.target) {
        dailyQuestState.progress[id] = 0;
      }
    }
    saveDailyQuests();
  }

  anklebreakWasTriggered = false;
  anklebreakTriggeredTeachers.clear();

  if (anklebreakTimer !== null) {
    clearTimeout(anklebreakTimer);
    anklebreakTimer = null;
  }

  anklebreakEl.classList.remove("show");
  anklebreakTintEl.classList.remove("show");

  menu.classList.add("hidden");
  document.getElementById("gameSetup").classList.add("hidden");
  gameOver.classList.add("hidden");
  shopPanel.classList.remove("show");
  settingsPanel.classList.remove("show");
  document.getElementById("questPanel").classList.remove("show");
  document.getElementById("bestScoresPanel").classList.remove("show");
  document.getElementById("playerStatsPanel").classList.remove("show");
  mainMenuButton.classList.add("show");

  if (expansionMode === 'lab') loadMap('lab');
  else if (bossModeActive()) loadMap("boss");
  resetDuelMatch();
  resetGame();

  running = true;
  // Start the selected soundtrack only after the match is marked active.
  // Spectrum stays on the same HTMLAudioElement without resetting its position.
  startSelectedMusic();

  hud.style.display = "block";

  message.textContent = expansionMode === "lab"
    ? "WEAPON TESTING LAB"
    : duelActive() ? "1v1 DUEL — COLLECT SURVIVAL WEAPONS · P1 S | P2 DOWN"
    : bossModeActive() && coopActive() ? "2-PLAYER BOSS FIGHT — P1 S | P2 DOWN"
    : coopActive() ? "2-PLAYER SURVIVAL — P1 S | P2 DOWN"
    : bossModeActive() ? "BOSS FIGHT — DEFEAT THE GIANT TEACHER!"
    : survivalModeActive() ? "SURVIVAL MODE" : "DODGE THE TEACHER!";

  updateSurvivalHud();
  document.getElementById('multiplayerHud').classList.toggle('show',multiplayerActive());
  updateMultiplayerHud();

  lastTime =
    gameplayNow();

  scheduleGameFrame();

}


function resetGame() {
  if(typeof extrasReset==='function')extrasReset();
  // Starting any run (including leaving the weapon testing lab) must begin
  // with a completely clean battlefield, not just an empty bullet list.
  conceptDeployables.length = 0;
  conceptParadoxBursts.length = 0;
  conceptTeleportFX.length = 0;
  conceptParadoxReturnFX.length = 0;
  hourglassMeleeAnimations.length = 0;
  survivalBullets.length = 0;
  clearArcadeEffects();
  railgunLaserFlashes.length = 0;
  weaponShotParticles.length = 0;
  berserkerBlastEffects.length = 0;
  for (const owner of [1, 2]) {
    conceptMarionetteState[owner].lock = 0;
    conceptMarionetteState[owner].cooldowns = [0, 0, 0, 0];
    conceptHourglassState[owner].drain = 0;
    conceptHourglassState[owner].lastShot = -100;
  }
  if (duelActive()) {
    student.duelBurn=student.duelChill=0;
    playerTwo.duelBurn=playerTwo.duelChill=0;
  }

  const startPlatform = platforms[1] || platforms[0];
  student.h = 50;
  student.x = startPlatform.x + 40;
  student.y = startPlatform.y - student.h;

  student.vx = 0;
  student.vy = 0;
  student.facing = 1;
  student.dashCooldown = 0;
  student.dashDuration = 0;
  student.dashFlash = 0;
  student.tankKnockbackTimer = 0;
  dashRequested = false;

  student.health = SURVIVAL_MAX_HEALTH;
  student._modifierQuiet=0;student._modifierLastHP=student.health;
  if(typeof playerTwo!=="undefined"){playerTwo._modifierQuiet=0;playerTwo._modifierLastHP=playerTwo.health;}
  student.damageCooldown = 0;
  student.commanderShieldTimer = 0;
  survivalSupplyCountdown = SURVIVAL_SUPPLY_INTERVAL;
  survivalSupplyCrates.length = 0;
  survivalKills = 0;
  survivalFireCooldown = 0;
  fanWindupRemaining = 0;
  fanWindupFacing = 1;
  survivalNextSpawnAt = 3.2;
  survivalTeacherSerial = 1;
  survivalDamageFlash = 0;
  survivalAimPoint = null;
  survivalBullets.length = 0;
  clearArcadeEffects();
  railgunLaserFlashes.length = 0;
  railgunChargeRemaining = 0;
  fanWindupRemaining = 0;
  survivalShotFacingOverride = 0;
  weaponShotKick = 0;
  weaponMechanicTime = 0;
  weaponRotaryPhase = 0;
  weaponMuzzleFlash = 0;
  weaponShotParticles.length = 0;
  berserkerBlastEffects.length = 0;
  student.weaponRecoilTimer = 0;
  student.ionRecoilTimer = 0;
  hunterBullets.length = 0;
  survivalWeaponKey = "pulse";
  survivalAmmo = SURVIVAL_WEAPONS.pulse.mag;
  survivalReserveAmmo = Math.max(0, chestAmmoSupply('pulse') - survivalAmmo);
  pendingWeaponChestChoice = null;
  document.getElementById('weaponChestChoice').style.display = 'none';
  document.getElementById('weaponChestReveal').style.display = 'none';
  survivalReloadTimer = 0;
  berserkerShotsInStreak = 0;
  berserkerLastShotAt = -Infinity;
  survivalFireHeld = false;
  survivalBurstRemaining = 0;
  survivalBurstTimer = 0;
  survivalBurstShotIndex = 0;
  survivalBurstAimX = null;
  survivalBurstAimY = null;
  student.ionRecoilTimer = 0;
  student.ionRecoilVelocity = 0;
  survivalChestNotice = "";
  survivalChestNoticeTimer = 0;
  survivalWaveNotice = "";
  survivalWaveNoticeTimer = 0;
  survivalWeaponChests.length = 0;
  survivalInvincibleMode = false;
  survivalInvincibilityCheatBuffer = "";
  survivalMaxWaveCheatEnabled = false;
  survivalModifierRandomizerAt=60;survivalModifierBossAt=90;survivalRegenQuiet=0;
  survivalWaveNumber = 1;
  survivalWaveStartTime = 0;
  survivalWaveStartKills = 0;
  survivalWaveClearing = false;
  survivalWaveCountdownStart = -1;
  survivalCommanderSpawnedThisWave = false;
  survivalNextSpawnAt = 3.2;
  allRunnersCheatEnabled = false;
  allChippersCheatEnabled = false;

  if (survivalModeActive() || duelActive()) {
    spawnSurvivalWeaponChests();
  }
  expansionResetRun();

  starlightParticles.length=0;
  starlightShootingStars.length=0;

  /*
   * Platform 1 is the actual starting platform.
   *
   * The first bottom-layer platform has top y=505 and the student's height is 50,
   * therefore the player's starting y is 455.
   */
  student.grounded = true;
  student.platform = 1;
  student.platformLastLanded = 1;


  /*
   * Each new game starts with exactly one teacher.
   * Teachers added during the previous run are removed.
   */
  if (teachers.length === 0) teachers.push({...expansionTeacherTemplate});
  teachers.length = 1;
  instantFiveTeachersMode = false;

  teacher = teachers[0];

  const initialTeacherSpawn = getTeacherSpawnPosition(0);
  if (initialTeacherSpawn) {
    teacher.x = initialTeacherSpawn.x;
    teacher.y = initialTeacherSpawn.y;
    teacher.platform = initialTeacherSpawn.platform;
    teacher.targetPlatform = initialTeacherSpawn.platform;
    teacher.physicalPlatform = initialTeacherSpawn.platform;
  } else {
    /*
     * Defensive fallback: keep the first teacher outside the play area
     * rather than spawning it within 300px of the player.
     */
    teacher.x = -1000;
    teacher.y = -1000;
    teacher.platform = -1;
    teacher.targetPlatform = -1;
    teacher.physicalPlatform = -1;
  }

  teacher.vx = 0;
  teacher.vy = 0;
  teacher.hp = SURVIVAL_TEACHER_HEALTH;
  teacher.maxHp = SURVIVAL_TEACHER_HEALTH;
  teacher.teacherNumber = 1;
  teacher.displayTeacherNumber = 1;
  teacher.jump = originalClassicChaseActive() ? 750 : randomTeacherJumpPower();

  if (survivalModeActive()) {
    rollTeacherClassTraits(teacher);
  } else {
    clearTeacherClassTraits(teacher);
  }

  teacher.grounded = !!initialTeacherSpawn;

  teacher.targetFloorSection =
    getStudentFloorSection();

  teacher.targetAction = "floor";
  teacher.committedJumpTarget = -1;
  teacher.strictNoShortcuts = false;
  teacher.floorOnlyInterceptor = false;
  teacher.physicalPlatform = initialTeacherSpawn ? initialTeacherSpawn.platform : -1;
  teacher.decisionTimer = 0;

  teacher.speedMultiplier = getDifficultySpeedMultiplier();
  teacher.speed =
    teacher.normalSpeed * teacher.speedMultiplier;
  teacher.enraged = false;

  teacher.jumpCooldown = 0;
  teacher.dropCooldown = 0;

  gameTime = 0;
  resetMultiplayerPlayers();

  scoreValue.textContent = "0.00";
  updateDashHud();

  if (bossModeActive()) {
    beginBossFight();
  } else if (expansionMode === "target" || expansionMode === "lab" || expansionMode === "trial" || duelActive()) {
    teachers.length = 0;
    survivalNextSpawnAt = Infinity;
  } else if (coopActive()) {
    if (createAdditionalTeacher(survivalTeacherSerial)) survivalTeacherSerial++;
  }
}



// Shared sound-effect output: 1.75x volume, without touching music buses.
// One gain per AudioContext prevents stacking boosts across simultaneous effects.
const SFX_VOLUME_MULTIPLIER = 1.75;
const boostedSfxOutputs = new WeakMap();
function boostedSfxDestination(ac){
  let output=boostedSfxOutputs.get(ac);
  if(!output){
    output=ac.createGain();
    output.gain.value=SFX_VOLUME_MULTIPLIER;
    output.connect(ac.destination);
    boostedSfxOutputs.set(ac,output);
  }
  return output;
}

function playSynthSound(kind, volumeScale=1) {
  if (!allSoundEnabled) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ac = window.gameSfxContext || (window.gameSfxContext = new C());
    if (ac.state === "suspended") ac.resume();
    const o = ac.createOscillator(), g = ac.createGain();
    o.connect(g); g.connect(boostedSfxDestination(ac));
    const now = ac.currentTime;
    if (kind === "crunch") {
      o.type = "square"; o.frequency.setValueAtTime(180, now); o.frequency.exponentialRampToValueAtTime(55, now+.22);
      g.gain.setValueAtTime(.28 * volumeScale, now); g.gain.exponentialRampToValueAtTime(.001, now+.28); o.start(now); o.stop(now+.3);
    } else if (kind === "zap") {
      o.type = "sawtooth"; o.frequency.setValueAtTime(700, now); o.frequency.exponentialRampToValueAtTime(90, now+.35);
      g.gain.setValueAtTime(.22 * volumeScale, now); g.gain.exponentialRampToValueAtTime(.001, now+.38); o.start(now); o.stop(now+.4);
    } else {
      o.type = "triangle"; o.frequency.setValueAtTime(220, now); o.frequency.exponentialRampToValueAtTime(45, now+.65);
      g.gain.setValueAtTime(.24 * volumeScale, now); g.gain.exponentialRampToValueAtTime(.001, now+.7); o.start(now); o.stop(now+.72);
    }
  } catch(e) {}
}


/*
 * Distinct Survival weapon firing sounds.
 * Each shot gets tiny randomized pitch/timing differences so rapid fire
 * sounds lively instead of repeating the exact same sample every time.
 */
/*
 * SURVIVAL RELOAD SOUNDS:
 * Reloadable weapons play a mechanical/energy cue at the start and a
 * distinct lock-in cue when the magazine is ready. Pitch is varied by
 * weapon so each reload has a little of that weapon's personality.
 */
function playSurvivalReloadSound(weaponKey, phase="start") {
  if (!allSoundEnabled) return;

  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;

    const ac =
      window.gameSfxContext ||
      (window.gameSfxContext = new C());

    if (ac.state === "suspended") ac.resume();

    const now = ac.currentTime;
    const pitchMap = {
      pulse: 1.05,
      auto: 1.18,
      scatter: 0.92,
      rapid: 1.28,
      ion: 0.72,
      comet: 1.38,
      prism: 1.12,
      nova: 0.98,
      rocket: 0.68,
      graphicSniper: 0.82,
      blackholeLauncher: 0.58
    };
    const hash = [...weaponKey].reduce((h,ch)=>((h*33+ch.charCodeAt(0))>>>0),5381);
    const p = (pitchMap[weaponKey] || 1) * (0.76 + (hash%53)/100);
    const signature = hash % 4;


    function reloadTone(type, startFreq, endFreq, duration, gain, delay=0) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = now + delay;

      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, startFreq * p), t);
      o.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq * p),
        t + duration
      );

      g.gain.setValueAtTime(Math.min(0.95, gain), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      o.connect(g);
      g.connect(boostedSfxDestination(ac));
      o.start(t);
      o.stop(t + duration + 0.02);
    }

    if (phase === "complete") {
      // Magazine/energy-cell lock plus a bright "ready" confirmation.
      reloadTone("square", 260, 430, 0.075, 0.13);
      reloadTone("triangle", 520, 980, 0.105, 0.11, 0.035);
      reloadTone("sine", 150, 230, 0.12, 0.09, 0.012);
      reloadTone(["sine","square","triangle","sawtooth"][signature],
        260+(hash%420), 390+(hash%780), .07+(hash%8)*.012, .07, .065);

      if (weaponKey === "blackholeLauncher") {
        reloadTone("sine", 72, 145, 0.18, 0.13, 0.025);
      } else if (weaponKey === "rocket") {
        reloadTone("square", 95, 150, 0.13, 0.12, 0.020);
      } else if (weaponKey === "graphicSniper") {
        reloadTone("triangle", 900, 1450, 0.075, 0.09, 0.055);
      }
    } else {
      // Eject/open cue followed by an energy-cell/mechanical insertion.
      reloadTone("square", 390, 155, 0.10, 0.12);
      reloadTone("triangle", 185, 320, 0.13, 0.10, 0.070);
      reloadTone("sine", 105, 72, 0.16, 0.08, 0.018);
      reloadTone(["triangle","sawtooth","sine","square"][signature],
        180+(hash%600), 90+(hash%270), .12+(hash%9)*.015, .085, .12);

      if (weaponKey === "blackholeLauncher") {
        reloadTone("sawtooth", 180, 42, 0.22, 0.11, 0.040);
      } else if (weaponKey === "rocket") {
        reloadTone("square", 125, 65, 0.18, 0.11, 0.045);
      } else if (weaponKey === "graphicSniper") {
        reloadTone("square", 760, 280, 0.065, 0.10, 0.025);
      }
    }
  } catch(e) {}
}


// Procedural, theme-specific SFX. All nodes are short-lived and respect mute.
function themedWeaponFX(kind,owner=1){
 if(!allSoundEnabled)return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  const ac=window.gameSfxContext||(window.gameSfxContext=new C());
  if(ac.state==='suspended')ac.resume();
  const now=ac.currentTime;
  const presets={
   rain:[.42,1450,430,.065],starThrow:[.25,920,165,.095],starBurst:[.55,150,34,.15],
   spearThrow:[.22,720,145,.095],electric:[.30,1750,170,.11],
   yinYang:[.32,235,46,.15],yinCrit:[.46,1100,75,.17],
   polarRed:[.36,155,41,.13],polarBlue:[.40,105,29,.15],
   polarCollide:[.55,280,26,.20],polarRepel:[.35,130,38,.14],
   blackhole:[.68,94,20,.19],teleport:[.52,900,38,.14],
   puppet1:[.18,410,115,.10],puppet2:[.45,125,42,.16],
   puppet3:[.38,650,95,.13],puppet4:[.62,390,31,.15],
   sword:[.43,180,38,.18],ropePull:[.18,310,65,.08],
   ropeTie:[.34,390,90,.12],paperFold:[.23,950,180,.08],
   paperHit:[.27,670,78,.13]
  };
  const [duration,high,low,vol]=presets[kind]||presets.electric;
  const o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();
  o.type=['starBurst','polarCollide','blackhole','puppet2','sword','yinYang'].includes(kind)?'sawtooth':'triangle';
  o.frequency.setValueAtTime(high,now);
  o.frequency.exponentialRampToValueAtTime(Math.max(20,low),now+duration);
  f.type='lowpass';f.frequency.value=kind==='rain'?2400:1600;
  g.gain.setValueAtTime(.0001,now);
  g.gain.linearRampToValueAtTime(vol,now+.018);
  g.gain.exponentialRampToValueAtTime(.0001,now+duration);
  o.connect(f);f.connect(g);g.connect(boostedSfxDestination(ac));o.start(now);o.stop(now+duration+.02);
  // A filtered noise layer supplies physical texture: rainfall, paper,
  // rope friction, wind, explosions, and electrical crackle.
  const noisy=['rain','starThrow','starBurst','spearThrow','electric','yinCrit','polarCollide','polarRepel','blackhole','teleport','puppet1','puppet3','sword','ropePull','ropeTie','paperFold','paperHit'];
  if(noisy.includes(kind)){
   if(!ac._themedNoise){
    const b=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),a=b.getChannelData(0);
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    ac._themedNoise=b;
   }
   const src=ac.createBufferSource(),filter=ac.createBiquadFilter(),gain=ac.createGain();
   src.buffer=ac._themedNoise;
   filter.type='bandpass';
   filter.frequency.value=kind==='rain'?1750:kind.startsWith('paper')?2900:kind.startsWith('rope')?850:kind==='blackhole'?190:1150;
   filter.Q.value=kind==='rain'?.3:.75;
   gain.gain.setValueAtTime(.0001,now);
   gain.gain.linearRampToValueAtTime(kind==='rain'?.06:.10,now+.012);
   gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
   src.connect(filter);filter.connect(gain);gain.connect(boostedSfxDestination(ac));
   src.start(now,Math.random()*.4);src.stop(now+duration);
  }
 }catch(e){}
}
function playSurvivalWeaponSound(weaponKey, shotIndex=0) {
  if (!allSoundEnabled) return;

  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;

    const ac =
      window.gameSfxContext ||
      (window.gameSfxContext = new C());

    if (ac.state === "suspended") ac.resume();

    const now = ac.currentTime;
    const variation = 0.94 + Math.random() * 0.12;

    /*
     * WEAPON SOUND BOOST:
     * Every Survival weapon layer is played at 2x its previous gain.
     * Individual layers are capped below 1.0 to avoid hard clipping.
     */
    const weaponVolumeBoost = 3.0;

    function tone(type, startFreq, endFreq, duration, gain, delay=0) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = now + delay;

      o.type = type;
      o.frequency.setValueAtTime(
        Math.max(20, startFreq * variation),
        t
      );
      o.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq * variation),
        t + duration
      );

      const boostedGain =
        Math.min(0.95, Math.max(0.0001, gain * weaponVolumeBoost));

      g.gain.setValueAtTime(boostedGain, t);
      g.gain.exponentialRampToValueAtTime(
        0.0001,
        t + duration
      );

      o.connect(g);
      g.connect(boostedSfxDestination(ac));
      o.start(t);
      o.stop(t + duration + 0.02);
    }

    switch (weaponKey) {
      case "waterJet":
        tone('sine',680,180,.17,.035);tone('triangle',310,95,.13,.018);break;
      case "airBurst": {
        // Tempest Cannon: a deep, powerful cyclone launch rather than a
        // high-pitched chirp. A filtered gust supplies the rushing-air body,
        // while several falling bass tones add weight to the blast.
        // Cache one noise buffer to avoid generating samples every shot.
        if (!ac._tempestGustBuffer) {
          const seconds = 0.70;
          const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
          const samples = buf.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
          ac._tempestGustBuffer = buf;
        }
        const gust = ac.createBufferSource();
        gust.buffer = ac._tempestGustBuffer;
        const highpass = ac.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 70;
        const lowpass = ac.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(1900, now);
        lowpass.frequency.exponentialRampToValueAtTime(470, now + 0.52);
        const gustVolume = ac.createGain();
        gustVolume.gain.setValueAtTime(0.0001, now);
        gustVolume.gain.linearRampToValueAtTime(0.18, now + 0.025);
        gustVolume.gain.setValueAtTime(0.14, now + 0.15);
        gustVolume.gain.exponentialRampToValueAtTime(0.0001, now + 0.57);
        gust.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(gustVolume);
        gustVolume.connect(boostedSfxDestination(ac));
        gust.start(now, Math.random() * 0.08);
        gust.stop(now + 0.58);
        // Lower-frequency attack and rumbling tail; intentionally subdued
        // enough to blend with the wind without harsh clipping.
        tone('sine', 170, 48, .45, .080);
        tone('triangle', 260, 67, .34, .035, .008);
        tone('sine', 88, 38, .53, .040, .020);
        break;
      }
      case "earthCannon":
        tone('triangle',155,42,.34,.085);tone('sawtooth',105,35,.25,.035);break;
      case "iceShard":
        tone('sine',1550,440,.26,.037);tone('triangle',2300,860,.19,.025);break;
      case "phantomSplitter":
        tone('triangle',1100,350,.13,.055);
        tone('sine',1800,750,.16,.038,.02);
        tone('square',440,160,.09,.025);
        break;
      case "heatwaveCannon": {
        // Original broadband air/combustion roar. Overlapping noise bursts
        // produce a steady white-noise-like flamethrower hiss while firing.
        // Cache the noise so rapid firing does not reallocate audio buffers.
        if (!ac._hellfireNoiseBuffer) {
          const duration = .64;
          const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate*duration), ac.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
          ac._hellfireNoiseBuffer=buffer;
        }
        const source=ac.createBufferSource();
        source.buffer=ac._hellfireNoiseBuffer;
        const highpass=ac.createBiquadFilter();
        highpass.type='highpass';
        highpass.frequency.value=180;
        const lowpass=ac.createBiquadFilter();
        lowpass.type='lowpass';
        lowpass.frequency.value=6200;
        const noiseGain=ac.createGain();
        const duration=.265;
        noiseGain.gain.setValueAtTime(.0001,now);
        noiseGain.gain.linearRampToValueAtTime(.009,now+.028);
        noiseGain.gain.setValueAtTime(.008,now+.17);
        noiseGain.gain.exponentialRampToValueAtTime(.0001,now+duration);
        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(noiseGain);
        noiseGain.connect(boostedSfxDestination(ac));
        source.start(now,Math.random()*.18);
        source.stop(now+duration+.01);
        // Quiet bass turbulence gives the air hiss some weight.
        tone('sine',92,75,.20,.0008);
        break;
      }
      case "berserker": {
        // Berserker: a heavy, grounded game-shot report. Use transient-rich
        // filtered noise instead of pitched square/saw synth notes, with a
        // low impact, brief mechanical action and subtle room reflection.
        // Reuse the compressor and pre-generated noise buffer across shots.
        // This avoids generating tens of thousands of random samples and
        // allocating a permanent audio graph for every full-auto round.
        let cached = ac._tuffBerserkerAudio;
        if (!cached) {
          const bus = ac.createGain();
          bus.gain.value = 0.88;
          const compressor = ac.createDynamicsCompressor();
          compressor.threshold.value = -24;
          compressor.knee.value = 8;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.002;
          compressor.release.value = 0.20;
          bus.connect(compressor);
          compressor.connect(boostedSfxDestination(ac));
          const length = 0.58;
          const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate);
          const samples = buffer.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
          cached = ac._tuffBerserkerAudio = {bus, buffer};
        }
        const {bus, buffer} = cached;

        function reportNoise(start, duration, lowCut, highCut, peak, attack=0.002) {
          const source = ac.createBufferSource();
          source.buffer = buffer;
          const highpass = ac.createBiquadFilter();
          highpass.type = "highpass";
          highpass.frequency.value = lowCut;
          const lowpass = ac.createBiquadFilter();
          lowpass.type = "lowpass";
          lowpass.frequency.value = highCut;
          const gain = ac.createGain();
          const t = now + start;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(peak, t + attack);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
          source.connect(highpass);
          highpass.connect(lowpass);
          lowpass.connect(gain);
          gain.connect(bus);
          source.start(t);
          source.stop(t + duration + 0.005);
        }

        // Hard muzzle snap layered over a much heavier, lower report.
        // A short midrange thump provides weight on small speakers while
        // the long low-frequency tail supplies the deep cannon-like body.
        reportNoise(0,     0.060, 1500, 10000, 0.85, 0.0008);
        reportNoise(0.002, 0.155,  250,  3200, 1.00, 0.0020);
        reportNoise(0.006, 0.265,   75,   950, 1.05, 0.0030);
        reportNoise(0.012, 0.390,   30,   330, 0.95, 0.0060);
        // A mechanical recoil slam and a broad, muted reflected boom.
        reportNoise(0.050, 0.090,  550,  4200, 0.22, 0.0015);
        reportNoise(0.090, 0.485,   90,  1500, 0.26, 0.0140);

        function impactBass(startFreq, endFreq, duration, peak, delay=0) {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          const t = now + delay;
          osc.type = "sine";
          osc.frequency.setValueAtTime(startFreq * variation, t);
          osc.frequency.exponentialRampToValueAtTime(endFreq * variation, t + duration);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(peak, t + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
          osc.connect(gain);
          gain.connect(bus);
          osc.start(t);
          osc.stop(t + duration + 0.01);
        }
        // Staggered pitch drops emphasize the initial punch and long bass bloom.
        impactBass(175, 45, 0.29, 0.58);
        impactBass(98, 29, 0.44, 0.39, 0.007);
        impactBass(62, 27, 0.50, 0.20, 0.024);
        break;
      }
      case "pulse":
        // Bright pulse + bass punch + electric sparkle.
        tone("square", 880, 190, 0.13, 0.055);
        tone("sine", 240, 95, 0.16, 0.045, 0.006);
        tone("triangle", 1650, 520, 0.09, 0.026, 0.012);
        tone("sine", 110, 62, 0.18, 0.026, 0.004);
        break;

      case "auto":
        // Fast plasma chirp with extra electrical snap and body.
        tone("sawtooth", 620, 260, 0.055, 0.025);
        tone("sine", 980, 500, 0.045, 0.018, 0.004);
        tone("square", 1320, 420, 0.035, 0.012, 0.002);
        tone("sine", 180, 105, 0.060, 0.014, 0.005);
        break;

      case "scatter":
        // Wide shotgun-like energy blast with sparkling upper layers.
        tone("sawtooth", 520, 115, 0.18, 0.050);
        tone("triangle", 1180, 390, 0.13, 0.032, 0.012);
        tone("sine", 1650, 760, 0.10, 0.020, 0.022);
        tone("square", 250, 72, 0.20, 0.040);
        tone("triangle", 2300, 1050, 0.08, 0.016, 0.030);
        break;

      case "rapid":
        // Snappy repeater with a brighter click and low kick.
        tone("square", 760, 330, 0.070, 0.032);
        tone("triangle", 1320, 650, 0.055, 0.018, 0.003);
        tone("sine", 190, 105, 0.075, 0.018);
        tone("square", 1850, 900, 0.032, 0.011, 0.004);
        break;

      case "ion":
        // Heavy two-stage electrical cannon burst.
        if (shotIndex === 0) {
          tone("square", 180, 62, 0.16, 0.085);
          tone("sawtooth", 520, 150, 0.14, 0.065, 0.002);
          tone("sine", 78, 42, 0.20, 0.090, 0.004);
          tone("triangle", 380, 920, 0.11, 0.050, 0.008);
          tone("square", 1450, 310, 0.10, 0.030, 0.012);
        } else {
          tone("square", 135, 38, 0.30, 0.120);
          tone("sawtooth", 980, 72, 0.26, 0.095, 0.002);
          tone("sine", 72, 30, 0.34, 0.130, 0.004);
          tone("triangle", 310, 48, 0.28, 0.075, 0.010);
          tone("square", 1900, 180, 0.16, 0.045, 0.014);
        }
        break;

      case "comet":
        // Compact automatic pops with extra sizzling layers.
        tone("square", 390, 150, 0.040, 0.027);
        tone("sawtooth", 760, 280, 0.030, 0.016, 0.002);
        tone("triangle", 1250, 520, 0.026, 0.010, 0.003);
        tone("sine", 150, 95, 0.042, 0.012);
        break;

      case "prism":
        // Glassy shotgun blast with several shimmering harmonics.
        tone("triangle", 940, 260, 0.17, 0.047);
        tone("sine", 1500, 620, 0.15, 0.032, 0.010);
        tone("sine", 2050, 950, 0.11, 0.018, 0.020);
        tone("square", 310, 92, 0.18, 0.032);
        tone("triangle", 2700, 1300, 0.09, 0.014, 0.026);
        break;

      case "nova":
        // Each burst shot has a rising pitch plus a deeper impact layer.
        {
          const step = 1 + Math.min(shotIndex, 9) * 0.035;
          tone("sawtooth", 540 * step, 155 * step, 0.095, 0.038);
          tone("sine", 980 * step, 360 * step, 0.080, 0.022, 0.004);
          tone("square", 220 * step, 82 * step, 0.10, 0.022);
          tone("triangle", 1550 * step, 650 * step, 0.055, 0.012, 0.006);
        }
        break;

      case "rocket":
        // Heavy launch, bass rumble, exhaust rasp, and ignition crack.
        tone("square", 125, 34, 0.34, 0.120);
        tone("sine", 68, 28, 0.40, 0.135, 0.002);
        tone("sawtooth", 105, 330, 0.27, 0.070, 0.010);
        tone("triangle", 240, 70, 0.24, 0.055, 0.014);
        tone("square", 820, 120, 0.09, 0.040, 0.006);
        break;

      case "rpg":
        // Fast rocket launch with added thump and exhaust crack.
        tone("square", 185, 70, 0.15, 0.052);
        tone("sawtooth", 120, 310, 0.12, 0.030, 0.008);
        tone("sine", 74, 38, 0.17, 0.048);
        tone("triangle", 720, 170, 0.08, 0.024, 0.005);
        break;

      case "graphicSniper": {
        // Heavy precision cannon: immediate hard report, a weighty
        // sub-bass impact, and a short, distant metallic decay.
        // Only changes audio: projectile stats and recoil stay intact.
        tone("square", 1050, 170, 0.105, 0.052);
        tone("sawtooth", 320, 62, 0.225, 0.049, 0.002);
        tone("sine", 125, 34, 0.385, 0.110, 0.002);
        tone("triangle", 185, 49, 0.305, 0.065, 0.008);
        tone("square", 2150, 450, 0.045, 0.020, 0.004);
        tone("triangle", 620, 115, 0.280, 0.022, 0.047);

        // A short filtered noise transient adds the missing percussive
        // punch that pure oscillators cannot reproduce on their own.
        // Use a compressor on the noise branch to prevent harsh peaks.
        const sampleRate = ac.sampleRate;
        const noiseLength = Math.ceil(sampleRate * 0.32);
        const noiseBuffer = ac.createBuffer(1, noiseLength, sampleRate);
        const noiseData = noiseBuffer.getChannelData(0);
        for (let i = 0; i < noiseLength; i++) {
          noiseData[i] = Math.random() * 2 - 1;
        }
        const noiseBus = ac.createDynamicsCompressor();
        noiseBus.threshold.value = -16;
        noiseBus.knee.value = 12;
        noiseBus.ratio.value = 5;
        noiseBus.attack.value = 0.002;
        noiseBus.release.value = 0.12;
        noiseBus.connect(boostedSfxDestination(ac));

        function sniperNoise(lowpass, highpass, start, duration, peak) {
          const source = ac.createBufferSource();
          source.buffer = noiseBuffer;
          const hp = ac.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = highpass;
          const lp = ac.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = lowpass;
          const envelope = ac.createGain();
          const t = now + start;
          envelope.gain.setValueAtTime(0.0001, t);
          envelope.gain.exponentialRampToValueAtTime(peak, t + 0.003);
          envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
          source.connect(hp);
          hp.connect(lp);
          lp.connect(envelope);
          envelope.connect(noiseBus);
          source.start(t);
          source.stop(t + duration + 0.01);
        }
        sniperNoise(6500, 450, 0, 0.095, 0.27); // sharp initial crack
        sniperNoise(600, 35, 0.009, 0.26, 0.25); // deep body and tail
        break;
      }

      case "blackholeLauncher":
        // Deep gravitational pulse with descending warped-space harmonics.
        tone("sine", 105, 28, 0.42, 0.105);
        tone("sawtooth", 520, 62, 0.30, 0.060, 0.004);
        tone("triangle", 980, 125, 0.24, 0.045, 0.008);
        tone("square", 165, 42, 0.32, 0.040, 0.012);
        tone("sine", 1850, 260, 0.18, 0.025, 0.016);
        break;

      case "pixelBeam":
        // Repeating beam hum with electric shimmer and a low energy core.
        tone("sine", 240, 205, 0.15, 0.034);
        tone("triangle", 1180, 820, 0.12, 0.024, 0.002);
        tone("sawtooth", 520, 360, 0.10, 0.015, 0.004);
        tone("sine", 92, 76, 0.16, 0.026);
        break;

      case "railgun":
        // Huge electromagnetic discharge following the .30s charge whine.
        tone("sawtooth",2400,82,.42,.14);
        tone("square",1050,58,.23,.115,.005);
        tone("sine",180,30,.60,.17);
        tone("triangle",3400,440,.14,.075,.008);
        tone("sine",840,190,.53,.05,.055);
        tone("square",110,42,.32,.07,.018);
        break;
      case "ricochet":
        // Warmer, weightier ricochet shot: softer midrange impact, low bass
        // thump and just a quiet mechanical edge instead of a piercing chirp.
        tone("triangle",480,175,.115,.038);
        tone("sine",155,68,.155,.038,.003);
        tone("square",520,205,.065,.011,.006);
        break;
      case "tesla":
        tone("sawtooth",1400,200,.17,.055);tone("square",2100,620,.09,.04);break;
      case "disc":
        tone("triangle",450,850,.18,.055);tone("sine",1200,430,.16,.03);break;
      case "overdrive":
        tone("square",370,90,.07,.04);tone("sine",150,60,.09,.028);break;
      case "echo":
        tone("sine",1100,420,.14,.04);tone("triangle",770,320,.20,.03,.05);break;
      case "fan": {
        // Natural gust: filtered rushing air, not pitched retro oscillators.
        // The quick attack follows the 0.2-second pullback/swing animation.
        const length = 0.58;
        const sampleCount = Math.ceil(ac.sampleRate * length);
        const airBuffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
        const air = airBuffer.getChannelData(0);
        // Soft, correlated noise sounds less crackly than raw white noise.
        let smooth = 0;
        for (let i = 0; i < sampleCount; i++) {
          smooth = smooth * 0.76 + (Math.random() * 2 - 1) * 0.24;
          air[i] = smooth * 1.6;
        }
        const gust = ac.createBufferSource();
        gust.buffer = airBuffer;
        const high = ac.createBiquadFilter();
        high.type = 'highpass';
        high.frequency.setValueAtTime(100, now);
        high.frequency.exponentialRampToValueAtTime(310, now + 0.12);
        high.frequency.exponentialRampToValueAtTime(115, now + 0.55);
        const low = ac.createBiquadFilter();
        low.type = 'lowpass';
        low.Q.value = 0.6;
        low.frequency.setValueAtTime(520, now);
        low.frequency.exponentialRampToValueAtTime(2600, now + 0.115);
        low.frequency.exponentialRampToValueAtTime(460, now + 0.54);
        const envelope = ac.createGain();
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.linearRampToValueAtTime(0.29, now + 0.055);
        envelope.gain.linearRampToValueAtTime(0.39, now + 0.14);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.57);
        gust.connect(high);
        high.connect(low);
        low.connect(envelope);
        envelope.connect(boostedSfxDestination(ac));
        gust.start(now);
        gust.stop(now + length);

        // A quiet, short rush at the leading edge suggests the paper fan
        // snapping open without introducing musical or electronic tones.
        const snap = ac.createBufferSource();
        snap.buffer = airBuffer;
        const snapFilter = ac.createBiquadFilter();
        snapFilter.type = 'bandpass';
        snapFilter.frequency.value = 1800;
        snapFilter.Q.value = 0.48;
        const snapGain = ac.createGain();
        snapGain.gain.setValueAtTime(0.0001, now);
        snapGain.gain.linearRampToValueAtTime(0.12, now + 0.009);
        snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        snap.connect(snapFilter);
        snapFilter.connect(snapGain);
        snapGain.connect(boostedSfxDestination(ac));
        snap.start(now);
        snap.stop(now + 0.10);
        break;
      }
      // Dedicated audio signatures for newer and special Survival weapons.
      case "bigBang":
        tone("sine",165,37,0.390,0.090);
        tone("sawtooth",850,95,0.240,0.045);
        break;
      case "bow":
        tone("triangle",1127,237,0.240,0.032);
        tone("sine",577,112,0.190,0.027);
        break;
      case "controlRocket":
        tone("triangle",999,209,0.168,0.032);
        tone("sine",449,84,0.190,0.027);
        break;
      case "cursedMarionette":
        tone("triangle",410,205,0.240,0.035);
        tone("sine",980,340,0.280,0.030);
        break;
      case "hourglassAges":
        themedWeaponFX('sword');break;
      case "bounty":
        tone("triangle",630,170,0.320,0.055);
        tone("sine",940,420,0.270,0.028);
        break;
      case "knotTie":
        themedWeaponFX('ropeTie');break;
      case "lightningSpear":
        themedWeaponFX('spearThrow');break;
      case "paradoxWeaver":
        themedWeaponFX('teleport');break;
      case "polarityDriver":
        tone("sine",340,105,0.230,0.045);
        tone("triangle",1150,420,0.180,0.032);
        break;
      case "quantumDuplicator":
        tone("sine",730,250,0.250,0.038);
        tone("square",1050,580,0.120,0.018);
        break;
      case "scalesJudgment":
        tone("triangle",930,440,0.250,0.040);
        tone("sine",1450,760,0.190,0.026);
        break;
      case "stardustBlaster":
        themedWeaponFX('starThrow');break;
      case "thousandfoldScroll":
        themedWeaponFX('paperFold');break;
      case "yinYangCaster":
        themedWeaponFX('yinYang');break;
      default:
        // Richer fallback so any future weapon is not silent.
        tone("sawtooth", 700, 90, 0.18, 0.030);
        tone("sine", 240, 80, 0.20, 0.024, 0.004);
        tone("triangle", 1300, 420, 0.10, 0.016, 0.008);
        break;
    }
  } catch(e) {}
}

function playStarlightAnkleSound() {
  if (!allSoundEnabled) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ac = window.gameSfxContext || (window.gameSfxContext = new C());
    if (ac.state === "suspended") ac.resume();

    const now = ac.currentTime;

    // Tiny bell-like sparkles: bright, airy notes that appear one after another.
    const notes = [
      { t:0.00, f:1318.51, end:0.34, gain:0.055 },
      { t:0.07, f:1760.00, end:0.38, gain:0.048 },
      { t:0.14, f:2093.00, end:0.42, gain:0.044 },
      { t:0.23, f:2637.02, end:0.46, gain:0.038 },
      { t:0.34, f:3135.96, end:0.50, gain:0.032 },
      { t:0.48, f:3520.00, end:0.55, gain:0.026 }
    ];

    for (const n of notes) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(n.f, now + n.t);
      o.frequency.exponentialRampToValueAtTime(n.f * 1.035, now + n.t + n.end);

      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.exponentialRampToValueAtTime(n.gain, now + n.t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.end);

      o.connect(g);
      g.connect(boostedSfxDestination(ac));
      o.start(now + n.t);
      o.stop(now + n.t + n.end + 0.03);
    }

    // A soft descending shimmer gives the impression of a shooting-star trail.
    const shimmer = ac.createOscillator();
    const shimmerGain = ac.createGain();
    shimmer.type = "triangle";
    shimmer.frequency.setValueAtTime(2850, now + 0.02);
    shimmer.frequency.exponentialRampToValueAtTime(980, now + 0.72);
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.exponentialRampToValueAtTime(0.020, now + 0.035);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(boostedSfxDestination(ac));
    shimmer.start(now + 0.02);
    shimmer.stop(now + 0.80);
  } catch(e) {}
}


function playCelestialChestFinaleSound(durationMs=12200) {
  if (!allSoundEnabled) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ac = window.gameSfxContext || (window.gameSfxContext = new C());
    if (ac.state === "suspended") ac.resume();

    const now = ac.currentTime;
    const duration = Math.max(4, durationMs / 1000);

    // Soft crystalline bed that rises for the whole finale.
    const bed = ac.createOscillator();
    const bed2 = ac.createOscillator();
    const bedGain = ac.createGain();
    bed.type = "sine";
    bed2.type = "triangle";
    bed.frequency.setValueAtTime(220, now);
    bed.frequency.exponentialRampToValueAtTime(660, now + duration * .88);
    bed2.frequency.setValueAtTime(330, now);
    bed2.frequency.exponentialRampToValueAtTime(990, now + duration * .88);
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.exponentialRampToValueAtTime(0.020, now + .35);
    bedGain.gain.linearRampToValueAtTime(0.034, now + duration * .72);
    bedGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    bed.connect(bedGain); bed2.connect(bedGain); bedGain.connect(boostedSfxDestination(ac));
    bed.start(now); bed2.start(now);
    bed.stop(now + duration + .05); bed2.stop(now + duration + .05);

    // Twinkling shooting-star notes continue through the spin and opening.
    const scale = [1046.5, 1318.5, 1568, 1760, 2093, 2637, 3136];
    const count = Math.floor(duration / .32);
    for (let i = 0; i < count; i++) {
      const t = .18 + i * .32;
      if (t >= duration - .25) break;
      const o = ac.createOscillator();
      const g = ac.createGain();
      const f = scale[(i * 3 + (i % 2)) % scale.length];
      o.type = i % 3 === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(f, now + t);
      o.frequency.exponentialRampToValueAtTime(f * 1.08, now + t + .24);
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.exponentialRampToValueAtTime(0.025 + (i % 4) * .004, now + t + .018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + .30);
      o.connect(g); g.connect(boostedSfxDestination(ac));
      o.start(now + t); o.stop(now + t + .33);
    }

    // Final bright celestial sweep timed near the chest opening.
    const sweep = ac.createOscillator();
    const sweepGain = ac.createGain();
    const sweepStart = Math.max(0, duration - 3.2);
    sweep.type = "sine";
    sweep.frequency.setValueAtTime(720, now + sweepStart);
    sweep.frequency.exponentialRampToValueAtTime(3520, now + duration - .35);
    sweepGain.gain.setValueAtTime(0.0001, now + sweepStart);
    sweepGain.gain.exponentialRampToValueAtTime(0.042, now + duration - 1.0);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    sweep.connect(sweepGain); sweepGain.connect(boostedSfxDestination(ac));
    sweep.start(now + sweepStart); sweep.stop(now + duration + .05);
  } catch(e) {}
}

function playEquippedAnkleSound() {
  if (!allSoundEnabled) return;
  if (equippedEffect === "starlight") playStarlightAnkleSound();
  else if (equippedSound === "matadora") playMatadoraFunk();
  else if (equippedSound === "pulse") playPulseImpactSound();
  else playSynthSound(equippedSound);
}

function playDeathSound() { if (!allSoundEnabled) return; playSynthSound("death"); }

function playButtonSound() {
  if (!allSoundEnabled) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ac = window.gameSfxContext || (window.gameSfxContext = new C());
    if (ac.state === "suspended") ac.resume();
    const o=ac.createOscillator(),g=ac.createGain(); o.type="square"; o.frequency.value=520;
    g.gain.setValueAtTime(.06,ac.currentTime); g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.07);
    o.connect(g);g.connect(boostedSfxDestination(ac));o.start();o.stop(ac.currentTime+.08);
  } catch(e) {}
}


function playPulseImpactSound(){
  if (!allSoundEnabled) return;
  try{
    const AC=window.AudioContext||window.webkitAudioContext;
    const ac=new AC();
    const o=ac.createOscillator(),g=ac.createGain();
    o.type="sine";
    o.frequency.setValueAtTime(165,ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(58,ac.currentTime+.20);
    g.gain.setValueAtTime(.12,ac.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.24);
    o.connect(g);g.connect(boostedSfxDestination(ac));o.start();o.stop(ac.currentTime+.25);
  }catch(e){}
}

function applyAnkleVisualEffect() {
  anklebreakTintEl.classList.remove("rainbow","red","pixel","nova","frost","starlight");
  anklebreakEl.classList.toggle("celestialAnklebreak", equippedEffect === "starlight");
  if (equippedEffect !== "classic") anklebreakTintEl.classList.add(equippedEffect);
}

function loseGame() {
  // Secret KTP testing mode: no death can end Classic/Survival runs.
  // A best-of-three duel must still end when a player wins two rounds.
  if (ktpInvincibleMode && !duelActive()) return;


  if (!running)
    return;

  running = false;
  if(typeof extrasHideUI==='function')extrasHideUI();
  savePlayerStats();

  playDeathSound();
  stopAllBackgroundMusic();
  mainMenuButton.classList.remove("show");
  hud.style.display = "none";

  if (bossModeActive()) {
    gameOverTitle.textContent = 'BOSS FIGHT OVER';
    gameOverSubtitle.textContent = coopActive() ? 'BOTH PLAYERS WERE DEFEATED.' : 'THE GIANT TEACHER DEFEATED YOU.';
    finalBestLine.style.display = 'none';
    finalSurvivalKills.style.display = 'none';
  } else if (duelActive()) {
    gameOverTitle.textContent = '1v1 DUEL FINISHED';
    gameOverSubtitle.textContent = 'A PLAYER HAS WON!';
    finalBestLine.style.display = 'none';
    finalSurvivalKills.style.display = 'none';
  } else if (!survivalModeActive()) {
    const mapBest = getBestSurvivalTime();
    if (gameTime > mapBest) {
      setBestSurvivalTime(gameTime);
    }

    gameOverTitle.textContent = "CAUGHT!";
    gameOverSubtitle.textContent = "THE TEACHER CAUGHT YOU.";
    finalBestLine.style.display = "";
    finalSurvivalKills.style.display = "none";
    refreshSurvivalRecordDisplay();
  } else {
    /*
     * Save Survival Mode records separately for each map:
     * longest run time and highest teacher kill count.
     */
    saveSurvivalModeRecords(
      gameTime,
      survivalKills,
      currentMapKey
    );

    gameOverTitle.textContent = "SURVIVAL OVER";
    gameOverSubtitle.textContent = "THE TEACHERS OVERWHELMED YOU.";
    finalBestLine.style.display = "none";
    finalSurvivalKills.style.display = "";
    finalKillCount.textContent = String(survivalKills);
  }

  finalScore.textContent = formatSurvivalTime(gameTime);

  gameOver.classList.remove("hidden");
  expansionFinishRun();

}


function returnToMainMenu() {
  closeRunPause(false);
  running = false;
  if(typeof extrasHideUI==='function')extrasHideUI();
  bossFightStarted = false;
  bossSlowRemaining = 0;
  bossFreezeP1 = 0;
  bossSilenceP1 = 0;
  bossDashLockP1 = 0;
  playerTwo.bossDashLockRemaining = 0;
  bossDashFields.length = 0;
  bossTitanFireballs.length = 0;
  bossTitanLava.length = 0;
  bossTitanFlood = null;
  bossFieldHitCooldownP1 = 0;
  playerTwo.bossFreezeRemaining = 0;
  bossLightningStrikes.length = 0;
  bossEclipsePulses.length = 0;
  bossAttackProjectiles.length = 0;
  bossGroundWaves.length = 0;
  bossHealthCrates.length = 0;
  bossHealthCrateCountdown = BOSS_HEALTH_CRATE_INTERVAL;
  resetDuelMatch();
  if(currentMapKey==='boss') loadMap('pyramid');
  if(currentMapKey==='lab'){
    // Never leave the Lab selected as the normal Classic/Survival map.
    loadMap(MAPS[expansionReturnMapKey] && expansionReturnMapKey!=='lab'
      ? expansionReturnMapKey : 'pyramid');
  }
  expansionMode="";
  expansionUpdateLabControls();
  expansionStopSoundtrack();
  savePlayerStats();
  stopAllBackgroundMusic();

  if (anklebreakTimer !== null) {
    clearTimeout(anklebreakTimer);
    anklebreakTimer = null;
  }

  anklebreakWasTriggered = false;
  anklebreakTriggeredTeachers.clear();
  anklebreakEl.classList.remove("show");
  anklebreakTintEl.classList.remove("show", "rainbow", "red", "pixel", "nova", "frost", "starlight");

  shopPanel.classList.remove("show");
  settingsPanel.classList.remove("show");
  document.getElementById("questPanel").classList.remove("show");
  document.getElementById("bestScoresPanel").classList.remove("show");
  document.getElementById("playerStatsPanel").classList.remove("show");
  saveDailyQuests();
  gameOver.classList.add("hidden");
  hud.style.display = "none";
  mainMenuButton.classList.remove("show");
  menu.classList.remove("hidden");
  startCalmMenuMusic();
  document.getElementById("gameSetup").classList.add("hidden");
  survivalHud.classList.remove("show");
  document.getElementById('multiplayerHud').classList.remove('show');
  document.body.classList.remove("survivalModeActive", "weaponLabMode");
  survivalBullets.length = 0;
  clearArcadeEffects();
  railgunLaserFlashes.length = 0;
  hunterBullets.length = 0;
  for(const k of Object.keys(mpKeys)) mpKeys[k]=false;
  keys.left=keys.right=keys.jump=false;

  message.textContent = "DODGE THE TEACHER!";
  draw();
}

// In-run pause menu. Stop gameplay updates without ending the current run.
let runPaused = false;
let pauseStartedAt = 0;
let pauseSettingsOpen = false;
const runPauseMenu = document.getElementById('runPauseMenu');
function openRunPause() {
  if (!running || runPaused || pendingWeaponChestChoice) return;
  runPaused = true;
  pauseStartedAt = performance.now();
  survivalFireHeld = false;
  if (typeof p2SurvivalState !== 'undefined') p2SurvivalState.survivalFireHeld = false;
  keys.left = keys.right = keys.jump = false;
  if (typeof dashRequested !== 'undefined') dashRequested = false;
  if (typeof mpKeys !== 'undefined') for (const key of Object.keys(mpKeys)) mpKeys[key] = false;
  runPauseMenu.classList.add('show');
  document.getElementById('pauseResume').focus();
}
function closeRunPause(resume = true) {
  if (!runPaused) return;
  const duration = performance.now() - pauseStartedAt;
  // Keep game-clock-based cooldowns and effects frozen during the pause.
  if (typeof weaponChoicePausedMs !== 'undefined') weaponChoicePausedMs += duration;
  runPaused = false;
  pauseSettingsOpen = false;
  settingsPanel.classList.remove('pauseSettingsOpen');
  runPauseMenu.classList.remove('show');
  lastTime = performance.now();
  if (resume) {
    keys.left = keys.right = keys.jump = false;
    if (typeof mpKeys !== 'undefined') for (const key of Object.keys(mpKeys)) mpKeys[key] = false;
  }
}
document.getElementById('pauseResume').addEventListener('click', () => { playButtonSound(); closeRunPause(); });
document.getElementById('pauseSettings').addEventListener('click', () => {
  playButtonSound();
  pauseSettingsOpen = true;
  settingsPanel.classList.add('pauseSettingsOpen');
  openSettings();
});
document.getElementById('pauseLeave').addEventListener('click', () => {
  playButtonSound();
  closeRunPause(false);
  returnToMainMenu();
});
window.addEventListener('keydown', function(e) {
  if (e.code !== 'Escape' || !running) return;
  if (typeof tutorial !== 'undefined' && tutorial.active) return;
  if (pendingWeaponChestChoice) return;
  if (runPaused && settingsPanel.classList.contains('show')) {
    closeSettings();
    settingsPanel.classList.remove('pauseSettingsOpen');
    pauseSettingsOpen = false;
  } else if (runPaused) closeRunPause();
  else openRunPause();
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

mainMenuButton.addEventListener("click", function() {
  playButtonSound();
  returnToMainMenu();
});

caughtMainMenu.addEventListener("click", function() {
  playButtonSound();
  returnToMainMenu();
});

window.addEventListener("keydown", function(e) {
  if (e.code === "Escape" && running && !runPaused) {
    e.preventDefault();
    openRunPause();
  }
});

/*
 * SECRET CODE: DAILY_REFRESH
 *
 * Type DAILY_REFRESH (case-insensitive) at any time to replace all three
 * active daily quests with three freshly selected quests. Their progress
 * starts at zero and previously completed quest rewards are not taken away.
 */
const dailyRefreshCheatCode = "daily_refresh";
const dailyRefreshAltCheatCode = "=()";
let dailyRefreshCheatBuffer = "";
let dailyRefreshAltCheatBuffer = "";

function showDailyRefreshCheatMessage() {
  let msg = document.getElementById("dailyRefreshCheatMessage");

  if (!msg) {
    msg = document.createElement("div");
    msg.id = "dailyRefreshCheatMessage";
    msg.style.cssText =
      "position:fixed;top:22px;left:50%;transform:translateX(-50%);" +
      "z-index:100005;background:rgba(8,12,22,.96);" +
      "border:1px solid rgba(255,216,77,.65);border-radius:12px;" +
      "padding:12px 20px;color:#ffd84d;font:800 16px system-ui,sans-serif;" +
      "letter-spacing:.6px;box-shadow:0 8px 30px rgba(0,0,0,.48);" +
      "pointer-events:none;opacity:0;transition:opacity .2s";
    document.body.appendChild(msg);
  }

  msg.textContent = "DAILY QUESTS REFRESHED";
  msg.style.opacity = "1";

  setTimeout(function() {
    msg.style.opacity = "0";
  }, 2200);
}

window.addEventListener("keydown", function(e) {
  if (window.gameCheatsUnlocked !== true) return;
  if (e.ctrlKey || e.metaKey || e.altKey)
    return;

  let refreshed = false;

  /*
   * Original code: DAILY_REFRESH
   */
  let typed = "";

  if (/^[a-zA-Z]$/.test(e.key)) {
    typed = e.key.toLowerCase();
  } else if (e.key === "_") {
    typed = "_";
  }

  if (typed) {
    dailyRefreshCheatBuffer += typed;

    while (
      dailyRefreshCheatBuffer.length > 0 &&
      !dailyRefreshCheatCode.startsWith(dailyRefreshCheatBuffer)
    ) {
      dailyRefreshCheatBuffer =
        dailyRefreshCheatBuffer.slice(1);
    }

    if (dailyRefreshCheatBuffer === dailyRefreshCheatCode) {
      dailyRefreshCheatBuffer = "";
      refreshed = true;
    }
  }

  /*
   * Alternate code: =()
   * Type equals, left parenthesis, right parenthesis in that order.
   */
  if (e.key === "=" || e.key === "(" || e.key === ")") {
    dailyRefreshAltCheatBuffer += e.key;

    while (
      dailyRefreshAltCheatBuffer.length > 0 &&
      !dailyRefreshAltCheatCode.startsWith(dailyRefreshAltCheatBuffer)
    ) {
      dailyRefreshAltCheatBuffer =
        dailyRefreshAltCheatBuffer.slice(1);
    }

    if (dailyRefreshAltCheatBuffer === dailyRefreshAltCheatCode) {
      dailyRefreshAltCheatBuffer = "";
      refreshed = true;
    }
  }

  if (refreshed) {
    refreshDailyQuestsFromCheat();
    showDailyRefreshCheatMessage();
  }
});

/* ============================================================
   GAME STATE
============================================================ */

function checkGameState() {
  if(expansionMode==='lab' || duelActive())return;
  if (coopActive() && p1RespawnTimer > 0) return;

  const playerBox = {
    x: student.x,
    y: student.y,
    w: student.w,
    h: student.h
  };

  const playerCenter =
    student.x +
    student.w / 2;

  let nearestDistance = Infinity;
  let nearestTeacherY = Infinity;

  for (let teacherIndex = 0; teacherIndex < teachers.length; teacherIndex++) {

    const currentTeacher = teachers[teacherIndex];

    const teacherBox = {
      x: currentTeacher.x - 8,
      y: currentTeacher.y - 5,
      w: currentTeacher.w + 16,
      h: currentTeacher.h + 10
    };

    const teacherCenter =
      currentTeacher.x +
      currentTeacher.w / 2;

    const distance =
      Math.abs(
        playerCenter -
        teacherCenter
      );

    const yDifference =
      Math.abs(
        (student.y + student.h / 2) -
        (currentTeacher.y + currentTeacher.h / 2)
      );

    /*
     * ANKLEBREAK:
     * The HUD displays the horizontal distance rounded to pixels.
     * Trigger when that displayed distance reaches zero and the
     * teacher is within the normal 100 px vertical range of the player (or 10,000 px in huge-range testing mode).
     *
     * The trigger re-arms after they separate, so each new encounter
     * can show the effect again.
     */
    const anklebreakCondition =
      !survivalModeActive() &&
      Math.round(distance) === 0 &&
      yDifference <= (hugeAnklebreakRangeMode ? 10000 : 100);

    /*
     * Each teacher owns its own anklebreak contact latch. This means
     * Teacher #2 or #3 can trigger the full effect even if another teacher
     * is currently overlapping the player's anklebreak zone.
     */
    const thisTeacherAlreadyTriggered =
      anklebreakTriggeredTeachers.has(teacherIndex);

    if (
      anklebreakCondition &&
      !thisTeacherAlreadyTriggered
    ) {

      anklebreakTriggeredTeachers.add(teacherIndex);
      anklebreakWasTriggered = true;

      addAnkle();
      playEquippedAnkleSound();
      applyAnkleVisualEffect();

      anklebreakEl.classList.remove("show");
      anklebreakTintEl.classList.remove("show");

      /*
       * Force both CSS animations to restart for EVERY teacher's anklebreak.
       */
      void anklebreakEl.offsetWidth;
      void anklebreakTintEl.offsetWidth;

      anklebreakTintEl.classList.add("show");
      anklebreakEl.classList.add("show");

      if (anklebreakTimer !== null)
        clearTimeout(anklebreakTimer);

      /*
       * LESS INTRUSIVE ANKLEBREAK EFFECTS:
       * Normal mode keeps the existing 2-second display.
       * Reduced mode clears the text + screen effect after 0.55 seconds.
       * Rewards, sounds, collision logic, and anklebreak mechanics are
       * deliberately unchanged.
       */
      const anklebreakVisualDuration =
        lessIntrusiveAnklebreakEffects ? 550 : 2000;

      anklebreakTimer = setTimeout(function() {

        anklebreakEl.classList.remove("show");
        anklebreakTintEl.classList.remove("show");
        anklebreakTimer = null;

      }, anklebreakVisualDuration);

    }

    if (!anklebreakCondition) {
      anklebreakTriggeredTeachers.delete(teacherIndex);
    }

    if (
      rectOverlap(
        playerBox,
        teacherBox
      )
    ) {

      if (survivalModeActive()) {
        /*
         * TELEPORTER CONTACT:
         * Reaching the student ends its chase. Show the same 1-second warning
         * before returning it to the furthest platform.
         */
        if (
          currentTeacher.teleporter &&
          currentTeacher.teleporterState === "chase"
        ) {
          scheduleTeleporterRetreat(currentTeacher);
        }

        if (
          !currentTeacher.shield && // Shield Teachers are defensive only: no contact damage or knockback.
          !(currentTeacher.bossType && currentTeacher.bossWindowState === 'attack') &&
          !(currentTeacher.bossHelper && bossHelpersPaused()) &&
          !survivalInvincibleMode &&
          !(student.commanderShieldTimer>0) &&
          !survivalDashInvulnerable() &&
          student.damageCooldown <= 0 &&
          (currentTeacher.retroGlitchDisarmedUntil||0)<=gameplayNow()/1000 &&
          (
            !currentTeacher.commander ||
            (currentTeacher.commanderAttackCooldown || 0) <= 0
          )
        ) {
          /*
           * Survival class contact-damage modifiers:
           *   Tank  = 1.25x damage
           *   Scout = 0.50x damage
           *   Other = normal damage
           *
           * Scout therefore deals half the usual player damage:
           * Easy = 6, Normal = 10, Hard = 14.
           */
          const teacherContactDamage =
            getSurvivalTeacherContactDamage() * (currentTeacher.phantomTeacher?.70:currentTeacher.protector?.5:1) *
            (currentTeacher.bossType ? 0.25 : currentTeacher.bossHelper ? 0.45 : 1) * // Boss/minion contact damage.
            (
              currentTeacher.commander
                ? 3.00
                : currentTeacher.tank
                  ? 1.25
                  : currentTeacher.scout
                    ? 0.50
                    : 1
            );

          student.health -= extrasIncomingDamage(teacherContactDamage*pulseWeakenMultiplier(currentTeacher)*(survivalModifier("glassCannon")?2:1));
          student._modifierQuiet=0;student._modifierLastHP=student.health;
          student.damageCooldown = SURVIVAL_DAMAGE_COOLDOWN;

          if (currentTeacher.commander) {
            currentTeacher.commanderAttackCooldown = 4.0;
          }

          survivalDamageFlash = 0.35;

          /*
           * CHIPPER DAMAGE REACTION:
           * The first successful hit locks the Chipper onto its highest-platform
           * retreat. If it accidentally damages the player again while escaping,
           * that extra hit NEVER resets or interrupts the retreat route.
           * Reaching the top restores full health, then normal chasing resumes.
           */
          if (
            survivalModeActive() &&
            currentTeacher.chipper
          ) {
            startChipperRetreat(currentTeacher);
          }

          /*
           * SCOUT CONTACT:
           * Scouts are lightweight/fast attackers and do NOT knock the player
           * back at all. They deal their reduced damage without changing the
           * player's horizontal or vertical velocity.
           */
          if (!currentTeacher.scout) {
            const knockDirection =
              playerCenter < teacherCenter ? -1 : 1;

            if (currentTeacher.commander) {
              /*
               * COMMANDER KNOCKBACK:
               * 1800 px/s is exactly 50% stronger than the Tank's 1200 px/s.
               * It uses the same natural velocity + drag system.
               */
              student.vx = knockDirection * 1800;
              student.tankKnockbackTimer = 0.60;
            } else if (currentTeacher.tank) {
              /*
               * TANK KNOCKBACK:
               * No teleport. Give the student a strong burst of horizontal
               * velocity, then updateStudent() naturally slows it with drag.
               * In open space this is tuned for roughly a 300 px shove.
               */
              student.vx = knockDirection * 1200;
              student.tankKnockbackTimer = 0.60;
            } else {
              student.vx = knockDirection * 420;
            }

            student.vy = -260;
            student.grounded = false;
          }

          playSynthSound("death", 0.22);
          updateSurvivalHud();

          if (student.health <= 0) {
            if (coopActive()) knockOutPlayerOne();
            else loseGame();
            return;
          }
        }
      } else {
        loseGame();
        return;
      }

    }

    if (distance < nearestDistance) {

      nearestDistance = distance;
      nearestTeacherY = currentTeacher.y;

    }

  }

  // Keep the legacy flag accurate for the rest of the game state.
  anklebreakWasTriggered = anklebreakTriggeredTeachers.size > 0;

  distanceEl.textContent =
    Number.isFinite(nearestDistance)
      ? Math.round(nearestDistance) + " px"
      : "---";

  const danger =
    Number.isFinite(nearestDistance)
      ? Math.max(
          0,
          Math.min(
            100,
            100 - nearestDistance / 4
          )
        )
      : 0;

  dangerFill.style.width =
    danger + "%";

  /*
   * The old changing bottom gameplay message was intentionally removed.
   * Distance/danger information already exists in the HUD, so the lower
   * border stays clean and unobstructed.
   */

}


const dashValueCached = document.getElementById("dashValue");
const dashHudCached = document.getElementById("dashHud");
const labDashCached = document.getElementById("labDash");
let lastDashReadyState = null;
function updateDashHud() {
  if (!dashValueCached || !dashHudCached) return;
  const locked = bossPlayerDashLocked(1);
  const ready = !locked && student.dashCooldown <= 0;
  const label = locked ? 'LOCKED '+formatGameStat(bossDashLockP1)+'s' :
    (ready ? 'READY' : formatGameStat(student.dashCooldown) + 's');
  if (dashValueCached.textContent !== label) dashValueCached.textContent = label;
  if (lastDashReadyState !== ready) {
    dashHudCached.classList.toggle("ready",ready);
    lastDashReadyState = ready;
  }
  if (expansionMode === "lab" && labDashCached &&
      labDashCached.textContent !== label) labDashCached.textContent = label;
}


/* ============================================================
   DRAW BACKGROUND
============================================================ */

// Boss-only arena scenery. Drawn once into the existing background cache.
// All decorative geometry stays behind the platforms, projectiles and players.
function drawBossArenaBackground(g) {
  const kind=selectedBossType;
  const palette={
    volt:['#070d2b','#152857','#273865','#b5d9ff'],
    frost:['#061c35','#124f73','#338eac','#c9f8ff'],
    titan:['#17070e','#4b1015','#9e3218','#ffad53'],
    eclipse:['#070416','#1a0c38','#39205c','#d8a4ff']
  }[kind]||['#070d2b','#152857','#273865','#b5d9ff'];
  g.save();
  const sky=g.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,palette[0]);sky.addColorStop(.62,palette[1]);sky.addColorStop(1,palette[2]);
  g.fillStyle=sky;g.fillRect(0,0,W,H);
  // Fixed-seed star/spark field: background never flickers between cached frames.
  for(let i=0;i<95;i++){
    const x=(i*131+47)%W,y=35+(i*71)%Math.floor(H*.69);
    const alpha=.15+(i%6)*.075;
    g.fillStyle=kind==='titan'?`rgba(255,155,74,${alpha})`:
      kind==='frost'?`rgba(212,250,255,${alpha})`:
      kind==='eclipse'?`rgba(212,163,255,${alpha})`:`rgba(252,238,173,${alpha})`;
    g.fillRect(x,y,i%8===0?3:2,i%8===0?3:2);
  }
  if(kind==='volt'){
    // Lightning academy: thunderclouds, electrified skyline, power pylons.
    for(let i=0;i<14;i++){
      const x=i*105-80,y=65+(i%3)*29;
      g.fillStyle=i%2?'#101b41':'#0c1534';
      for(let j=0;j<4;j++){g.beginPath();g.ellipse(x+j*35,y+(j%2)*8,53,23,0,0,Math.PI*2);g.fill();}
    }
    g.fillStyle='#111936';
    for(let i=0;i<16;i++){
      const x=i*83,h=115+(i*37)%175;
      g.fillRect(x,H-90-h,64,h);
      g.fillStyle='rgba(255,227,104,.4)';
      for(let y=H-85-h;y<H-100;y+=24)for(let j=0;j<3;j++)g.fillRect(x+10+j*16,y,5,8);
      g.fillStyle='#111936';
    }
    g.strokeStyle='rgba(190,226,255,.55)';g.lineWidth=4;
    for(let i=0;i<4;i++){
      const x=125+i*265;
      g.beginPath();g.moveTo(x,145);g.lineTo(x-20,215);g.lineTo(x+11,201);
      g.lineTo(x-18,287);g.stroke();
    }
    g.strokeStyle='#6fcfff';g.lineWidth=2;
    for(let i=0;i<5;i++){
      const x=i*245+35;g.beginPath();g.moveTo(x,H-94);g.lineTo(x+45,H-255);g.lineTo(x+90,H-94);
      g.moveTo(x+17,H-155);g.lineTo(x+73,H-155);g.stroke();
    }
  }else if(kind==='frost'){
    // Arctic citadel: aurora, distant ice peaks, snow-capped towers.
    for(let i=0;i<5;i++){
      const x=i*270-160;
      const aurora=g.createLinearGradient(x,0,x+260,H*.63);
      aurora.addColorStop(0,'rgba(95,255,211,0)');
      aurora.addColorStop(.5,'rgba(95,255,211,.19)');
      aurora.addColorStop(1,'rgba(95,255,211,0)');
      g.fillStyle=aurora;g.beginPath();g.moveTo(x+40,0);g.lineTo(x+170,0);
      g.lineTo(x+255,H*.65);g.lineTo(x+120,H*.65);g.fill();
    }
    for(let layer=0;layer<2;layer++){
      g.fillStyle=layer?'#23627c':'#18465e';
      g.beginPath();g.moveTo(0,H-90);
      for(let x=0;x<=W+160;x+=120){
        const peak=H-(layer?215:280)-(x*7%95);
        g.lineTo(x+60,peak);g.lineTo(x+125,H-95);
      }
      g.lineTo(W,H);g.lineTo(0,H);g.fill();
    }
    g.fillStyle='#8bd5e9';
    for(let i=0;i<7;i++){
      const x=80+i*160,h=75+(i%3)*45;
      g.fillRect(x,H-100-h,45,h);
      g.beginPath();g.moveTo(x-18,H-100-h);g.lineTo(x+22,H-143-h);
      g.lineTo(x+63,H-100-h);g.fill();
    }
    g.fillStyle='rgba(228,255,255,.55)';
    for(let i=0;i<35;i++)g.beginPath(),g.arc((i*167)%W,80+(i*113)%(H-180),2+(i%3),0,Math.PI*2),g.fill();
  }else if(kind==='titan'){
    // Volcanic fortress: caldera, smoke columns, molten rivers and obsidian spires.
    const glow=g.createRadialGradient(W*.52,H*.70,5,W*.52,H*.70,W*.7);
    glow.addColorStop(0,'rgba(255,125,23,.48)');glow.addColorStop(1,'rgba(255,80,20,0)');
    g.fillStyle=glow;g.fillRect(0,0,W,H);
    for(let i=0;i<11;i++){
      const x=i*115-70,h=160+(i*47)%140;
      g.fillStyle=i%2?'#230e18':'#32111a';
      g.beginPath();g.moveTo(x,H-90);g.lineTo(x+52,H-90-h);
      g.lineTo(x+98,H-90);g.fill();
      g.fillStyle='#f57b31';g.beginPath();g.moveTo(x+38,H-90-h+33);
      g.lineTo(x+52,H-90-h);g.lineTo(x+63,H-90-h+31);g.fill();
    }
    for(let i=0;i<7;i++){
      const x=80+i*165;
      g.fillStyle='rgba(255,92,24,.22)';
      g.beginPath();g.ellipse(x,H-95,70,12,0,0,Math.PI*2);g.fill();
      g.strokeStyle='rgba(255,152,51,.48)';g.lineWidth=5;
      g.beginPath();g.moveTo(x,H-93);g.lineTo(x-30,H-140);g.lineTo(x+25,H-180);g.stroke();
    }
    g.fillStyle='rgba(20,13,19,.36)';
    for(let i=0;i<7;i++){
      const x=90+i*168;
      for(let j=0;j<4;j++){g.beginPath();g.ellipse(x+j*9,140-j*34,35+j*13,23,0,0,Math.PI*2);g.fill();}
    }
  }else{
    // Eclipse throne: giant eclipsed moon, violet corona, floating ruined pillars.
    const cx=W*.72,cy=185;
    const halo=g.createRadialGradient(cx,cy,15,cx,cy,205);
    halo.addColorStop(0,'rgba(227,159,255,.6)');halo.addColorStop(.43,'rgba(144,75,255,.24)');
    halo.addColorStop(1,'rgba(106,34,182,0)');
    g.fillStyle=halo;g.beginPath();g.arc(cx,cy,205,0,Math.PI*2);g.fill();
    g.fillStyle='#d5a3ff';g.beginPath();g.arc(cx,cy,85,0,Math.PI*2);g.fill();
    g.fillStyle='#0a071c';g.beginPath();g.arc(cx-9,cy-4,81,0,Math.PI*2);g.fill();
    g.strokeStyle='rgba(180,107,255,.43)';g.lineWidth=2;
    for(let i=0;i<12;i++){
      const x=i*120-35,h=85+(i*53)%160,y=H-100-h;
      g.fillStyle=i%2?'#22133c':'#291b4b';
      g.fillRect(x,y,44,h);g.fillRect(x-8,y-10,60,13);
      g.beginPath();g.moveTo(x-5,y+20);g.lineTo(x+21,y-15);g.lineTo(x+50,y+20);g.stroke();
    }
    for(let i=0;i<6;i++){
      const x=(i*197+75)%W,y=175+(i*89)%270;
      g.fillStyle='rgba(122,73,191,.55)';
      g.beginPath();g.moveTo(x,y-25);g.lineTo(x+30,y);
      g.lineTo(x,y+18);g.lineTo(x-25,y);g.fill();
    }
  }
  // Bottom foundation, color-matched to the arena.
  g.fillStyle=kind==='frost'?'#0c344d':kind==='titan'?'#210b10':kind==='eclipse'?'#110922':'#0b1533';
  g.fillRect(0,H-75,W,75);
  g.restore();
}

function drawBackground(g = ctx) {
  if (bossModeActive()) { drawBossArenaBackground(g); return; }
  const theme = MAPS[currentMapKey].theme || "neon";
  if (theme === 'survivalTech') {
    const m=MAPS[currentMapKey];
    const grad=g.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,m.sky);grad.addColorStop(.68,m.horizon);grad.addColorStop(1,'#060814');
    g.fillStyle=grad;g.fillRect(0,0,W,H);
    // Layered science-fiction skyline, neon grid, reactor core and security lights.
    g.save();
    for(let i=0;i<19;i++){
      const x=i*67-12, ht=65+((i*41+currentMapKey.length*17)%145);
      g.fillStyle=i%3===0?'rgba(3,7,18,.9)':'rgba(6,10,27,.82)';
      g.fillRect(x,620-ht,46+(i%3)*8,ht);
      g.fillStyle=m.accent;g.globalAlpha=.14+(i%4)*.045;
      for(let y=630-ht;y<605;y+=23) for(let j=0;j<3;j++)g.fillRect(x+8+j*13,y,5,7);
      g.globalAlpha=1;
    }
    g.strokeStyle=m.accent;g.globalAlpha=.2;g.lineWidth=1;
    for(let y=365;y<620;y+=34){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();}
    for(let x=-250;x<1400;x+=95){g.beginPath();g.moveTo(W/2,340);g.lineTo(x,620);g.stroke();}
    g.globalAlpha=.12;g.fillStyle=m.accent;
    for(let i=0;i<5;i++){const x=125+i*208,y=80+(i%3)*45;
      g.beginPath();g.arc(x,y,30+i%2*15,0,Math.PI*2);g.fill();}
    g.globalAlpha=.7;g.strokeStyle=m.accent;g.lineWidth=2;
    for(let i=0;i<4;i++){let x=130+i*270,y=180+(i%2)*55;
      g.strokeRect(x,y,90,35);g.beginPath();g.moveTo(x+9,y+17);g.lineTo(x+80,y+17);g.stroke();}
    // Detailed, cached pixel-art machinery inspired by premium sci-fi platformers.
    // Pure decoration: no changes to platform collision, portals, or teacher AI.
    const seed=[...currentMapKey].reduce((a,c)=>a*31+c.charCodeAt(0),7)>>>0;
    const rand=(n)=>((Math.imul(n+seed,1664525)+1013904223)>>>0)/4294967296;
    // Distant structural panels, pipes and segmented hull plating.
    for(let row=0;row<9;row++)for(let col=0;col<15;col++){
      const x=col*78+(row%2)*-24,y=42+row*63;
      g.fillStyle=row%2?'rgba(9,19,40,.38)':'rgba(22,40,69,.35)';
      g.fillRect(x,y,75,59);
      g.strokeStyle='rgba(126,173,228,.12)';g.lineWidth=2;g.strokeRect(x+2,y+2,70,54);
      g.fillStyle='rgba(152,190,235,.10)';g.fillRect(x+8,y+9,30+rand(row*33+col)*26,3);
      g.fillStyle='rgba(1,4,14,.32)';g.fillRect(x+8,y+43,53,6);
      if(rand(row*47+col)>.63){g.fillStyle=m.accent;g.globalAlpha=.12;g.fillRect(x+56,y+15,4,24);g.globalAlpha=1;}
    }
    // Massive architectural columns and cable channels give the scene depth.
    for(let i=0;i<7;i++){
      const x=38+i*177;
      g.fillStyle='rgba(2,7,20,.48)';g.fillRect(x,25,22,595);
      g.fillStyle='rgba(102,149,202,.18)';g.fillRect(x+3,25,3,595);
      g.fillStyle='rgba(1,3,12,.55)';g.fillRect(x+14,25,5,595);
      for(let y=55;y<610;y+=82){g.fillStyle='rgba(115,160,215,.22)';g.fillRect(x-4,y,29,7);}
    }
    // Layered reactors, equipment bays and display screens.
    for(let i=0;i<8;i++){
      const x=52+i*139,y=120+(i%3)*117;
      g.fillStyle='rgba(3,8,24,.74)';g.fillRect(x,y,91,73);
      g.fillStyle='rgba(81,123,175,.33)';g.fillRect(x+3,y+3,85,4);
      g.strokeStyle='rgba(141,186,235,.3)';g.lineWidth=2;g.strokeRect(x+3,y+3,85,67);
      g.fillStyle=m.accent;g.globalAlpha=.20;g.fillRect(x+12,y+15,63,27);
      g.globalAlpha=.42;for(let b=0;b<4;b++)g.fillRect(x+13+b*15,y+50,9,3);
      g.globalAlpha=1;
      g.fillStyle='rgba(0,0,0,.48)';g.fillRect(x+39,y+9,13,5);
    }
    // Mechanical conduits and pinstripe lights.
    for(let i=0;i<5;i++){
      const y=72+i*118;
      g.fillStyle='rgba(4,10,25,.7)';g.fillRect(0,y,W,12);
      g.fillStyle='rgba(132,172,222,.22)';g.fillRect(0,y,W,2);
      g.fillStyle=m.accent;g.globalAlpha=.33;
      for(let x=28;x<W;x+=92)g.fillRect(x,y+5,45,2);
      g.globalAlpha=1;
    }
    // Fine pixel highlights and warning markers.
    for(let i=0;i<95;i++){
      const x=Math.floor(rand(i*19+8)*W),y=Math.floor(rand(i*41+13)*590);
      g.fillStyle=i%3===0?m.accent:'rgba(154,203,248,.28)';g.globalAlpha=i%3===0?.30:.35;
      g.fillRect(x,y,2+(i%3),2);g.globalAlpha=1;
    }
    g.restore();
    g.fillStyle='#060813';g.fillRect(0,650,W,50);
    return;
  }
  const palettes = {
    neon: ["#070a18", "#151c36", "#28142d"],
    sunset: ["#24102d", "#7b294f", "#f08a45"],
    forest: ["#071a18", "#123d31", "#1d5134"],
    lava: ["#16070a", "#4a1014", "#a33a1c"]
  };
  const colors = palettes[theme] || palettes.neon;

  const gradient = g.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.55, colors[1]);
  gradient.addColorStop(1, colors[2]);
  g.fillStyle = gradient;
  g.fillRect(0, 0, W, H);

  if (theme === "neon") {
    g.fillStyle = "#e7f6ff";
    g.beginPath();
    g.arc(850, 105, 48, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = "#7181b6";
    const stars = [[70,70],[145,135],[230,55],[315,120],[400,70],[500,45],
                   [610,105],[710,55],[950,65],[1020,160],[80,260],[180,210],
                   [920,250],[1010,310]];
    for (const star of stars) g.fillRect(star[0], star[1], 3, 3);

    g.fillStyle = "#0c1124";
    for (let i = 0; i < 20; i++) {
      const width = 40 + (i % 4) * 15;
      const height = 70 + (i % 6) * 20;
      g.fillRect(i * 65, H - 70 - height, width, height);
    }
  } else if (theme === "sunset") {
    g.fillStyle = "rgba(255,220,120,.9)";
    g.beginPath();
    g.arc(825, 145, 58, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = "rgba(255,190,120,.28)";
    for (let i = 0; i < 8; i++) g.fillRect(0, 170 + i * 42, W, 2);

    g.fillStyle = "#32172e";
    for (let i = 0; i < 18; i++) {
      const h = 50 + (i % 5) * 22;
      g.fillRect(i * 70, 620 - h, 55, h);
    }
  } else if (theme === "neonRetro") {
    // Pink neon retro / synthwave Towers.
    const sky=g.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,"#090018");
    sky.addColorStop(.52,"#23002f");
    sky.addColorStop(1,"#08000f");
    g.fillStyle=sky;g.fillRect(0,0,W,H);

    g.save();
    g.shadowColor="#ff3fce";g.shadowBlur=24;
    g.fillStyle="#ff77dd";
    g.beginPath();g.arc(845,135,58,0,Math.PI*2);g.fill();
    g.shadowBlur=0;
    g.fillStyle="#16001f";
    for(let y=102;y<168;y+=11)g.fillRect(785,y,120,5);
    g.restore();

    g.strokeStyle="rgba(255,70,215,.28)";
    g.lineWidth=1;
    for(let y=355;y<620;y+=32){
      g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();
    }
    for(let x=-250;x<W+250;x+=70){
      g.beginPath();g.moveTo(W/2,345);g.lineTo(x,620);g.stroke();
    }

    g.fillStyle="rgba(255,75,210,.08)";
    for(let i=0;i<18;i++)g.fillRect(i*68,260+(i%4)*28,38,360);

  } else if (theme === "pearlescent") {
    // Iridescent pearl-sky Chaos.
    const t=performanceMode ? 0 : gameplayNow()/2200;
    const pearl=g.createLinearGradient(0,0,W,H);
    pearl.addColorStop(0,"hsl("+((188+t*18)%360)+",58%,15%)");
    pearl.addColorStop(.27,"hsl("+((310+t*22)%360)+",54%,17%)");
    pearl.addColorStop(.53,"hsl("+((48+t*16)%360)+",57%,17%)");
    pearl.addColorStop(.78,"hsl("+((265+t*20)%360)+",53%,16%)");
    pearl.addColorStop(1,"hsl("+((175+t*18)%360)+",58%,14%)");
    g.fillStyle=pearl;g.fillRect(0,0,W,H);

    g.save();
    g.globalCompositeOperation=performanceMode ? "source-over" : "lighter";
    const pearlGlowCount=performanceMode ? 2 : 7;
    for(let i=0;i<pearlGlowCount;i++){
      const x=90+i*165+Math.sin(t+i)*22;
      const y=90+(i%3)*115+Math.cos(t*.8+i)*18;
      const r=90+(i%2)*35;
      const glow=g.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,i%2?"rgba(255,185,238,.105)":"rgba(145,245,255,.11)");
      glow.addColorStop(.55,i%3?"rgba(255,240,175,.045)":"rgba(195,175,255,.06)");
      glow.addColorStop(1,"rgba(255,255,255,0)");
      g.fillStyle=glow;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    }
    g.restore();

    g.fillStyle="rgba(255,255,255,.27)";
    for(let i=0;i<18;i++){
      const x=(i*73+37)%W,y=55+(i*97)%430;
      g.fillRect(x,y,2,2);
    }

  } else if (theme === "forest") {
    g.fillStyle = "rgba(180,255,200,.18)";
    g.beginPath();
    g.arc(830, 105, 75, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = "#0a281f";
    for (let i = 0; i < 18; i++) {
      const x = i * 68;
      const h = 80 + (i % 4) * 28;
      g.fillRect(x + 18, 620 - h, 12, h);
      g.beginPath();
      g.moveTo(x - 15, 620 - h + 35);
      g.lineTo(x + 24, 620 - h - 30);
      g.lineTo(x + 63, 620 - h + 35);
      g.fill();
    }
  } else if (theme === "lava") {
    g.fillStyle = "rgba(255,220,80,.18)";
    for (let i = 0; i < 12; i++) g.fillRect(i * 100, 110 + (i % 3) * 75, 4, 4);

    g.fillStyle = "#2a090b";
    for (let i = 0; i < 14; i++) {
      const h = 45 + (i % 5) * 25;
      g.fillRect(i * 85, 620 - h, 65, h);
    }
  }

  g.fillStyle =
    theme === "neonRetro" ? "#100014" :
    theme === "pearlescent" ? "#100d22" :
    theme === "lava" ? "#180609" : "#070912";
  g.fillRect(0, 650, W, 50);
}


/* ============================================================
   DRAW PLATFORMS
============================================================ */


function drawPlatform(p, g = ctx) {

  const theme = MAPS[currentMapKey].theme || "neon";
  const styles = {
    neon:   { base: "#303c68", top: "#5ef2d6", detail: "#56658f", dark: "#171e3a" },
    sunset: { base: "#7b3f5f", top: "#ffd166", detail: "#a96570", dark: "#32182e" },
    forest: { base: "#285b45", top: "#7ee787", detail: "#4e8c62", dark: "#102d23" },
    lava:   { base: "#633027", top: "#ffb347", detail: "#a84a2f", dark: "#250d0b" },
    neonRetro: { base: "#40104f", top: "#ff58d3", detail: "#b72a9e", dark: "#170020" },
    pearlescent: { base: "#544a78", top: "#c9fbff", detail: "#d7aeea", dark: "#211b38" }
  };
  const bossFloorStyles={
    volt:{base:'#233355',top:'#f5df80',detail:'#426487',dark:'#101a35'},
    frost:{base:'#245976',top:'#c6faff',detail:'#65b7d2',dark:'#0c3047'},
    titan:{base:'#4d2424',top:'#ff9a43',detail:'#b34e2c',dark:'#230f15'},
    eclipse:{base:'#332049',top:'#b787ff',detail:'#74529c',dark:'#170e28'}
  };
  const tech=theme==='survivalTech' ? MAPS[currentMapKey] : null;
  const st = tech ? {base:tech.horizon,top:tech.accent,detail:tech.accent,dark:tech.sky} :
    bossModeActive() ? bossFloorStyles[selectedBossType]||styles.neon : styles[theme]||styles.neon;

  g.fillStyle = "rgba(0,0,0,.5)";
  g.fillRect(p.x + 8, p.y + 8, p.w, p.h);

  g.fillStyle = st.base;
  g.fillRect(p.x, p.y, p.w, p.h);

  g.fillStyle = st.top;
  g.fillRect(p.x, p.y, p.w, 4);
  if (tech) {
    g.save();
    // Multi-layer metal deck with luminous trim and industrial rivets.
    const face=g.createLinearGradient(0,p.y,0,p.y+Math.max(p.h,20));
    face.addColorStop(0,'#263c59');face.addColorStop(.35,'#14243d');face.addColorStop(1,'#071322');
    g.fillStyle=face;g.fillRect(p.x,p.y+4,p.w,Math.max(0,p.h-4));
    g.fillStyle='rgba(180,220,255,.55)';g.fillRect(p.x+2,p.y+2,p.w-4,1);
    g.fillStyle=tech.accent;g.globalAlpha=.8;g.fillRect(p.x+3,p.y+5,p.w-6,2);
    g.globalAlpha=.16;g.fillRect(p.x+3,p.y+8,p.w-6,4);g.globalAlpha=1;
    for(let x=p.x+9;x<p.x+p.w-8;x+=31){
      g.fillStyle='rgba(5,10,23,.75)';g.fillRect(x,p.y+11,23,7);
      g.fillStyle='rgba(121,169,218,.28)';g.fillRect(x+2,p.y+12,18,2);
      g.fillStyle=tech.accent;g.globalAlpha=.46;g.fillRect(x+8,p.y+16,8,2);g.globalAlpha=1;
    }
    for(let x=p.x+5;x<p.x+p.w-4;x+=47){
      g.fillStyle='#8297b3';g.fillRect(x,p.y+3,2,2);
      g.fillStyle='rgba(1,4,13,.7)';g.fillRect(x,p.y+p.h-5,3,2);
    }
    g.fillStyle='rgba(0,0,0,.55)';g.fillRect(p.x,p.y+p.h-3,p.w,3);
    g.strokeStyle='rgba(128,176,226,.3)';g.lineWidth=1;g.strokeRect(p.x+.5,p.y+.5,p.w-1,p.h-1);
    g.restore();
  }

  g.fillStyle = st.detail;

  if (theme === "neonRetro") {
    g.save();
    g.shadowColor="#ff4fd1";g.shadowBlur=13;
    g.fillStyle="#ff64da";g.fillRect(p.x,p.y,p.w,3);
    g.shadowBlur=0;
    g.fillStyle="rgba(255,125,225,.5)";
    for(let x=p.x+9;x<p.x+p.w-8;x+=26){
      g.fillRect(x,p.y+9,15,2);
      g.fillRect(x+5,p.y+14,5,2);
    }
    g.restore();
  } else if (theme === "pearlescent") {
    g.save();
    const pg=g.createLinearGradient(p.x,p.y,p.x+p.w,p.y+p.h);
    pg.addColorStop(0,"#9ff7ff");
    pg.addColorStop(.28,"#ffb7eb");
    pg.addColorStop(.55,"#fff0ae");
    pg.addColorStop(.78,"#c8b6ff");
    pg.addColorStop(1,"#a7ffe6");
    g.globalAlpha=.78;g.fillStyle=pg;g.fillRect(p.x,p.y,p.w,4);
    g.globalAlpha=.30;
    for(let x=p.x+10;x<p.x+p.w-5;x+=28){
      g.fillStyle=(x/28)%2<1?"#b9fbff":"#ffd0ef";
      g.fillRect(x,p.y+9,13,3);
    }
    g.restore();
  } else if (theme === "sunset") {
    for (let x = p.x + 8; x < p.x + p.w - 5; x += 24) {
      g.fillRect(x, p.y + 8, 14, 4);
      g.fillRect(x + 5, p.y + 14, 7, 3);
    }
  } else if (theme === "forest") {
    for (let x = p.x + 10; x < p.x + p.w - 8; x += 28) {
      g.beginPath();
      g.arc(x, p.y + 13, 4, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - 2, p.y + 15, 4, 5);
    }
  } else if (theme === "lava") {
    for (let x = p.x + 8; x < p.x + p.w - 8; x += 32) {
      g.fillRect(x, p.y + 8, 18, 3);
      g.fillRect(x + 9, p.y + 14, 10, 3);
    }
  } else {
    for (let x = p.x + 10; x < p.x + p.w - 5; x += 28) {
      g.fillRect(x, p.y + 9, 12, 3);
    }
  }

  g.fillStyle = st.dark;
  g.fillRect(p.x, p.y + p.h - 5, p.w, 5);
}


function drawJumpPads() {
  const theme = MAPS[currentMapKey].theme;
  const now = performanceMode ? 0 : (starlightRenderNowMs || gameplayNow());

  for (let padIndex = 0; padIndex < jumpPads.length; padIndex++) {
    const pad = jumpPads[padIndex];
    const x = pad.x;
    const y = pad.y;
    const w = pad.w;
    const h = pad.h;
    const cx = x + w / 2;

    const pulse =
      performanceMode
        ? 1
        : 0.86 + Math.sin(now / 170 + padIndex * 1.7 + x * 0.02) * 0.14;

    ctx.save();

    /*
     * Every map now has its own jump-pad identity:
     * Pyramid = electric cyan / ancient-tech diamonds
     * Zigzag = sunset orange-pink / glowing zigzag energy
     * Towers = arcade magenta-cyan / retro scanline core
     * Chaos = pearlescent rainbow / celestial crystal shimmer
     *
     * Performance Mode keeps the themed artwork, but removes the expensive
     * large blurred aura and animation.
     */

    const visual = jumpPadVisualCache[padIndex];
    const edge = visual.edge;
    const glow = visual.glow;
    const dark = visual.dark;

    /* Wide floor aura — much brighter than the old rectangular pad. */
    if (!performanceMode) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      ctx.globalAlpha = 0.22 + pulse * 0.12;
      ctx.fillStyle = visual.aura;
      ctx.fillRect(
        x - w * 0.55,
        y - 30,
        w * 2.1,
        h + 60
      );

      /* A second concentrated bloom gives the pad a powered-up center. */
      ctx.globalAlpha = 0.20 + pulse * 0.15;
      ctx.shadowColor = glow;
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (34 + pulse * 12);
      ctx.fillStyle = glow;
      ctx.fillRect(x + 8, y + 2, w - 16, Math.max(4, h - 4));
      ctx.restore();
    }

    /* Dark raised base / casing. */
    ctx.globalAlpha = 1;
    ctx.fillStyle = dark;
    ctx.fillRect(x - 3, y + 3, w + 6, h - 1);

    ctx.fillStyle = "rgba(0,0,0,.42)";
    ctx.fillRect(x + 2, y + h - 2, w - 4, 5);

    /* Bright glass/energy top — gradient is cached per pad. */
    const face = visual.face;

    if (!performanceMode) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (24 + pulse * 12);
    }

    ctx.fillStyle = face;
    ctx.globalAlpha = performanceMode ? .92 : .90 + pulse * .08;
    ctx.fillRect(x, y, w, h);

    /* White-hot upper rim. */
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (performanceMode ? 0 : 14);
    ctx.shadowColor = edge;
    ctx.fillStyle = edge;
    ctx.globalAlpha = performanceMode ? .82 : .82 + pulse * .18;
    ctx.fillRect(x + 3, y, w - 6, 2);

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    /* ========================================================
       MAP-SPECIFIC DETAILS
       ======================================================== */
    if (theme === "neon") {
      /* Pyramid intentionally keeps a clean glowing pad face. */

    } else if (theme === "sunset") {
      /* Zigzag intentionally keeps a clean glowing pad face. */

    } else if (theme === "neonRetro") {
      /* Towers: 80s arcade scanline panel with alternating neon blocks. */
      ctx.shadowColor = "#ff49d6";
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (performanceMode ? 0 : 8);

      for (let px = x + 5, i = 0; px < x + w - 4; px += 10, i++) {
        ctx.fillStyle =
          i % 2 === 0
            ? "rgba(110,250,255,.98)"
            : "rgba(255,120,225,.98)";
        ctx.fillRect(px, y + 3, 5, h - 6);
      }

      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.fillRect(x + 5, y + h / 2 - 1, w - 10, 2);

      /* Retro end caps make the pad look like powered machinery. */
      ctx.fillStyle = "#78f8ff";
      ctx.fillRect(x - 3, y + 4, 5, h - 5);
      ctx.fillStyle = "#ff63d9";
      ctx.fillRect(x + w - 2, y + 4, 5, h - 5);

    } else if (theme === "pearlescent") {
      /* Chaos intentionally keeps a clean pearlescent pad face. */
    }

    /* Floating themed sparkles around every jump pad. */
    if (!performanceMode) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const sparkleColors = visual.sparkleColors;
      const sparkleCount = visual.sparkleCount;

      for (let i = 0; i < sparkleCount; i++) {
        const phase =
          now / (420 + (i % 4) * 75) +
          i * 1.91 +
          padIndex * 2.37;

        const orbitX =
          Math.sin(phase * 1.23) *
          (w * 0.47 + 9 + (i % 3) * 5);

        const rise =
          ((now * (0.018 + (i % 3) * 0.004) +
            i * 17 +
            padIndex * 11) % 42);

        const sx = cx + orbitX;
        const sy =
          y + h / 2 -
          5 -
          rise +
          Math.cos(phase * 1.7) * 5;

        const twinkle =
          0.45 +
          0.55 *
          Math.abs(Math.sin(phase * 2.4));

        const size =
          1.0 +
          (i % 3) * 0.45 +
          twinkle * 1.25;

        const sparkleColor =
          sparkleColors[i % sparkleColors.length];

        ctx.globalAlpha = 0.32 + twinkle * 0.60;
        ctx.fillStyle = sparkleColor;
        ctx.shadowColor = sparkleColor;
        ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (7 + twinkle * 12);

        /* Four-point star. */
        ctx.fillRect(
          sx - size * 1.8,
          sy - 0.55,
          size * 3.6,
          1.1
        );
        ctx.fillRect(
          sx - 0.55,
          sy - size * 1.8,
          1.1,
          size * 3.6
        );

        /* Tiny diamond center makes the sparkle feel brighter. */
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(
          -size * 0.65,
          -size * 0.65,
          size * 1.3,
          size * 1.3
        );
        ctx.restore();
      }

      ctx.restore();
    }

    /* Bright powered corners shared by every theme. */
    ctx.shadowColor = glow;
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (performanceMode ? 0 : 10);
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = .92;
    ctx.fillRect(x + 2, y + 2, 3, 3);
    ctx.fillRect(x + w - 5, y + 2, 3, 3);

    ctx.restore();
  }
}



/* ============================================================
   STARLIGHT CELESTIAL EFFECT
============================================================ */
let starlightParticles=[];
let starlightShootingStars=[];
let starlightTrailClock=0;
let starlightRenderNowMs = 0;

/*
 * Jump-pad render metadata is static for a loaded map. Caching gradients,
 * theme colors, and sparkle palettes removes repeated CanvasGradient and
 * Array creation while preserving the same animated appearance.
 */
let jumpPadVisualCache = [];

function rebuildJumpPadVisualCache() {
  jumpPadVisualCache.length = 0;

  const theme = MAPS[currentMapKey].theme;

  for (let padIndex = 0; padIndex < jumpPads.length; padIndex++) {
    const pad = jumpPads[padIndex];
    const x = pad.x;
    const y = pad.y;
    const w = pad.w;
    const h = pad.h;
    const cx = x + w / 2;

    let edge = "#55f7ff";
    let coreA = "#dfffff";
    let coreB = "#35cfe8";
    let glow = "#55f7ff";
    let dark = "#083b4a";
    let sparkleColors = ["#ffffff", "#8fffff", "#4eeeff"];

    if (theme === "sunset") {
      edge = "#ffcf69";
      coreA = "#fff0a6";
      coreB = "#ff5c8f";
      glow = "#ff6b73";
      dark = "#6d203f";
      sparkleColors = ["#fff5b0", "#ff9c66", "#ff6fa8"];
    } else if (theme === "neonRetro") {
      edge = "#70f6ff";
      coreA = "#ff9bea";
      coreB = "#8a5cff";
      glow = "#ff3fd2";
      dark = "#35165f";
      sparkleColors = ["#7cffff", "#ff74df", "#ffffff"];
    } else if (theme === "pearlescent") {
      edge = "#f6fbff";
      coreA = "#9ff7ff";
      coreB = "#ffb7eb";
      glow = "#e6c8ff";
      dark = "#40386d";
      sparkleColors = ["#ffffff", "#9ff7ff", "#ffb7eb", "#fff0a8"];
    }

    const face = ctx.createLinearGradient(x, y, x + w, y + h);

    if (theme === "pearlescent") {
      face.addColorStop(0, "#8ff7ff");
      face.addColorStop(.22, "#d9fbff");
      face.addColorStop(.43, "#ffb8ec");
      face.addColorStop(.64, "#fff0a8");
      face.addColorStop(.82, "#c7b5ff");
      face.addColorStop(1, "#9fffe2");
    } else if (theme === "sunset") {
      face.addColorStop(0, "#ffef9b");
      face.addColorStop(.28, "#ffb14f");
      face.addColorStop(.62, "#ff557f");
      face.addColorStop(1, "#e93ca8");
    } else if (theme === "neonRetro") {
      face.addColorStop(0, "#56f4ff");
      face.addColorStop(.30, "#a778ff");
      face.addColorStop(.58, "#ff54d4");
      face.addColorStop(1, "#72f7ff");
    } else {
      face.addColorStop(0, coreA);
      face.addColorStop(.36, "#69ffff");
      face.addColorStop(.68, coreB);
      face.addColorStop(1, "#b8ffff");
    }

    const aura = ctx.createRadialGradient(
      cx, y + h / 2, 2,
      cx, y + h / 2, w * 0.82
    );
    aura.addColorStop(0, glow);
    aura.addColorStop(0.18, glow);
    aura.addColorStop(0.48, glow + "66");
    aura.addColorStop(1, "rgba(0,0,0,0)");

    jumpPadVisualCache.push({
      edge, glow, dark, face, aura, sparkleColors,
      sparkleCount: theme === "pearlescent" ? 12 : 9
    });
  }
}


function starlightEquipped(){ return equippedEffect==="starlight"; }

function pearlescentColor(seed,alpha=1){
  const nowMs = starlightRenderNowMs || gameplayNow();
  const phase=(nowMs/18 + seed*71)%360;
  const hue=(phase<120)
    ? 180+phase*.32
    : phase<240
      ? 285+(phase-120)*.34
      : 42+(phase-240)*.30;
  return "hsla("+hue+",96%,86%,"+alpha+")";
}

function pearlescentGradient(x1,y1,x2,y2,alpha=1){
  const g=ctx.createLinearGradient(x1,y1,x2,y2);
  g.addColorStop(0,"rgba(130,245,255,0)");
  g.addColorStop(.28,"rgba(150,240,255,"+(alpha*.72)+")");
  g.addColorStop(.50,"rgba(255,185,238,"+(alpha*.92)+")");
  g.addColorStop(.70,"rgba(255,242,170,"+(alpha*.88)+")");
  g.addColorStop(.86,"rgba(190,175,255,"+(alpha*.78)+")");
  g.addColorStop(1,"rgba(255,255,255,"+alpha+")");
  return g;
}

const STARLIGHT_MAX_PARTICLES=90;
const STARLIGHT_MAX_SHOOTING_STARS=5;

/*
 * OPTIMIZED STARLIGHT JUMP-PAD BURST
 *
 * Jump-pad particles use pearlBoost=true. The old renderer built a new
 * radial CanvasGradient for every boosted particle on every frame.
 * These reusable glow sprites preserve the white/pearlescent bloom while
 * turning that expensive work into a simple drawImage().
 */
const STARLIGHT_PEARL_SPRITE_COUNT = 8;
const STARLIGHT_PEARL_SPRITE_SIZE = 64;
const starlightPearlSprites = [];

function ensureStarlightPearlSprites() {
  if (starlightPearlSprites.length) return;

  const palette = [
    ["#ffffff", "#9ff7ff", "#d7c2ff"],
    ["#ffffff", "#ffb7eb", "#9ff7ff"],
    ["#ffffff", "#fff0a8", "#c7b5ff"],
    ["#ffffff", "#c7b5ff", "#9fffe2"],
    ["#ffffff", "#9fffe2", "#ffb7eb"],
    ["#ffffff", "#d9fbff", "#fff0a8"],
    ["#ffffff", "#ffb8ec", "#c7b5ff"],
    ["#ffffff", "#b8ffff", "#ffb7eb"]
  ];

  for (let i = 0; i < STARLIGHT_PEARL_SPRITE_COUNT; i++) {
    const sprite = document.createElement("canvas");
    sprite.width = STARLIGHT_PEARL_SPRITE_SIZE;
    sprite.height = STARLIGHT_PEARL_SPRITE_SIZE;

    const gctx = sprite.getContext("2d");
    const half = STARLIGHT_PEARL_SPRITE_SIZE / 2;
    const gradient = gctx.createRadialGradient(
      half, half, 0,
      half, half, half
    );

    gradient.addColorStop(0, palette[i][0]);
    gradient.addColorStop(.22, palette[i][1]);
    gradient.addColorStop(.55, palette[i][2]);
    gradient.addColorStop(1, "rgba(255,255,255,0)");

    gctx.fillStyle = gradient;
    gctx.fillRect(
      0, 0,
      STARLIGHT_PEARL_SPRITE_SIZE,
      STARLIGHT_PEARL_SPRITE_SIZE
    );

    starlightPearlSprites.push(sprite);
  }
}


function starlightParticleLimit(){
  return performanceMode ? 28 : STARLIGHT_MAX_PARTICLES;
}

function starlightShootingStarLimit(){
  return performanceMode ? 2 : STARLIGHT_MAX_SHOOTING_STARS;
}

function burstStarlight(x,y,count=18,power=150,pearlBoost=false){
  if(!starlightEquipped()) return;
  const limit=starlightParticleLimit();
  count=Math.min(
    performanceMode ? Math.ceil(count*.35) : count,
    Math.max(0,limit-starlightParticles.length)
  );
  for(let i=0;i<count;i++){
    const a=Math.random()*Math.PI*2;
    const sp=power*(.35+Math.random()*.8);
    starlightParticles.push({
      x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-25,
      life:.45+Math.random()*.45,maxLife:.9,
      size:(pearlBoost?3.2:2)+Math.random()*(pearlBoost?5.2:4),
      seed:Math.random()*20,pearlBoost:pearlBoost,
      pearlSpriteIndex:pearlBoost
        ? (Math.random()*STARLIGHT_PEARL_SPRITE_COUNT)|0
        : 0
    });
  }
}

function updateStarlight(dt){
  if(!starlightEquipped()){
    starlightParticles.length=0;
    starlightShootingStars.length=0;
    return;
  }

  starlightTrailClock-=dt;
  if(starlightTrailClock<=0 && !bossPlayerInvisible(1)){
    starlightTrailClock=performanceMode ? .075 : .026;
    const trailCount=performanceMode ? 1 : 2;
    const particleLimit=starlightParticleLimit();

    /*
     * Cache player geometry/velocity once for this emission batch instead
     * of repeatedly reading and recomputing it for every dust particle.
     */
    const trailBaseX =
      student.x + student.w / 2 - student.facing * 5;
    const trailBaseY =
      student.y + student.h * .58;
    const trailVelocityX = -student.vx * .12;
    const facing = student.facing;

    for(
      let dust=0;
      dust<trailCount && starlightParticles.length<particleLimit;
      dust++
    ){
      starlightParticles.push({
        x:trailBaseX-facing*Math.random()*10+(Math.random()-.5)*8,
        y:trailBaseY+(Math.random()-.5)*18,
        vx:trailVelocityX-facing*(12+Math.random()*34)+(Math.random()-.5)*18,
        vy:(Math.random()-.5)*18,
        life:.75+Math.random()*.55,maxLife:1.30,
        size:.45+Math.random()*1.35,seed:Math.random()*20,dust:true,
        twinkle:Math.random()*Math.PI*2
      });
    }
  }

  if(
    starlightShootingStars.length<starlightShootingStarLimit() &&
    Math.random()<dt*(performanceMode ? .25 : .85)
  ){
    starlightShootingStars.push({
      x:Math.random()*W*.85,y:-25-Math.random()*100,
      vx:180+Math.random()*190,vy:260+Math.random()*170,
      life:1.8+Math.random()*.8,maxLife:2.6,len:35+Math.random()*55,seed:Math.random()*20
    });
  }

  /*
   * Update and compact the particle array in place. The old filter() call
   * created a brand-new array every frame; this keeps identical particles
   * and expiration behavior without that garbage-collection pressure.
   */
  const dustDrag = Math.pow(.35,dt);
  let particleWrite = 0;

  for(let i=0;i<starlightParticles.length;i++){
    const p=starlightParticles[i];
    p.x+=p.vx*dt;
    p.y+=p.vy*dt;
    p.vy+=(p.dust?-7:80)*dt;

    if(p.dust){
      p.vx*=dustDrag;
      p.twinkle=(p.twinkle||0)+dt*11;
    }

    p.life-=dt;

    if(p.life>0){
      starlightParticles[particleWrite++]=p;
    }
  }

  starlightParticles.length=particleWrite;

  const currentParticleLimit=starlightParticleLimit();
  if(starlightParticles.length>currentParticleLimit)
    starlightParticles.splice(
      0,
      starlightParticles.length-currentParticleLimit
    );

  /*
   * Same in-place compaction for shooting stars: no per-frame filter array.
   */
  let starWrite=0;

  for(let i=0;i<starlightShootingStars.length;i++){
    const st=starlightShootingStars[i];
    st.x+=st.vx*dt;
    st.y+=st.vy*dt;
    st.life-=dt;

    if(st.life>0 && st.x<W+120 && st.y<H+120){
      starlightShootingStars[starWrite++]=st;
    }
  }

  starlightShootingStars.length=starWrite;
}

function drawStarlightSky(){
  if(!starlightEquipped() || bossPlayerInvisible(1)) return;
  ctx.save();
  ctx.lineCap="round";
  for(const st of starlightShootingStars){
    const a=Math.max(0,Math.min(1,st.life/st.maxLife));
    const mag=Math.hypot(st.vx,st.vy)||1;
    const dx=st.vx/mag*st.len,dy=st.vy/mag*st.len;
    const g=pearlescentGradient(st.x-dx,st.y-dy,st.x,st.y,a);
    ctx.strokeStyle=g;ctx.lineWidth=3.1;
    ctx.shadowColor=pearlescentColor(st.seed,.9);
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (8);
    ctx.beginPath();ctx.moveTo(st.x-dx,st.y-dy);ctx.lineTo(st.x,st.y);ctx.stroke();

    const head=ctx.createRadialGradient(st.x,st.y,0,st.x,st.y,6);
    head.addColorStop(0,"rgba(255,255,255,"+a+")");
    head.addColorStop(.28,pearlescentColor(st.seed+2,a));
    head.addColorStop(.65,pearlescentColor(st.seed+6,a*.55));
    head.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=head;
    ctx.beginPath();ctx.arc(st.x,st.y,6,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

function drawStarlightPlayerEffects(){
  // No stardust, trail or aura may reveal a concealed player's location.
  if(!starlightEquipped() || bossPlayerInvisible(1)) return;
  ctx.save();

  /*
   * Performance Mode avoids the more expensive additive blend + blur.
   * Particles remain visible, but are intentionally simpler.
   */
  if (!performanceMode) {
    ctx.globalCompositeOperation="lighter";
    ctx.shadowColor="rgba(190,235,255,.45)";
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (2);
  } else {
    ctx.globalCompositeOperation="source-over";
    ctx.shadowBlur=0;
  }
  for(const p of starlightParticles){
    const a=Math.max(0,p.life/p.maxLife);
    const tw=p.dust ? (.55+.45*Math.abs(Math.sin(p.twinkle||0))) : 1;
    ctx.globalAlpha=a*tw;
    if(p.dust){
      const r=Math.max(1.2,p.size*2.15*a);

      if (performanceMode) {
        ctx.fillStyle=pearlescentColor(p.seed,a*.75);
        ctx.fillRect(p.x-r*.45,p.y-r*.45,r*.9,r*.9);
      } else {
        const pearl=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
        pearl.addColorStop(0,"rgba(255,255,255,"+a+")");
        pearl.addColorStop(.34,pearlescentColor(p.seed,a*.95));
        pearl.addColorStop(.72,pearlescentColor(p.seed+4,a*.34));
        pearl.addColorStop(1,"rgba(255,255,255,0)");
        ctx.fillStyle=pearl;
        ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();
      }
    }else{
      const rr=(p.size*a+.8)*(p.pearlBoost?1.45:1);
      if(p.pearlBoost){
        ensureStarlightPearlSprites();

        const sprite =
          starlightPearlSprites[
            p.pearlSpriteIndex % STARLIGHT_PEARL_SPRITE_COUNT
          ];

        /*
         * Match the old rr*2.4 glow radius. Alpha/lifetime still fade
         * exactly with the particle, but no gradient is allocated here.
         */
        const glowRadius = rr * 2.4;
        ctx.globalAlpha = a;
        ctx.drawImage(
          sprite,
          p.x - glowRadius,
          p.y - glowRadius,
          glowRadius * 2,
          glowRadius * 2
        );
      }else{
        ctx.fillStyle=pearlescentColor(p.seed,a);
        ctx.beginPath();ctx.arc(p.x,p.y,rr,0,Math.PI*2);ctx.fill();
      }
    }
    if(p.dust && p.size>1.25 && a>.45){
      ctx.fillStyle="rgba(255,255,255,"+(a*.8)+")";
      ctx.fillRect(p.x-.35,p.y-2.4*a,.7,4.8*a);
      ctx.fillRect(p.x-2.4*a,p.y-.35,4.8*a,.7);
    }else if(!p.dust && p.size>4){
      ctx.fillStyle="rgba(255,255,255,"+a+")";
      ctx.fillRect(p.x-1,p.y-5*a,2,10*a);
      ctx.fillRect(p.x-5*a,p.y-1,10*a,2);
    }
  }
  ctx.restore();
}

/* ============================================================
   DRAW STUDENT
============================================================ */

function drawCelestialPremiumAura() {
  if (!starlightEquipped()) return;

  const cx=student.x+student.w/2;
  const cy=student.y+student.h/2;
  const t=gameplayNow()/1000;
  const r=57+Math.sin(t*2.0)*2.2;

  ctx.save();

  /*
   * CELESTIAL 3D SPHERE AURA
   * Multiple off-center radial gradients + elliptical latitude/equator
   * lines create a transparent glass-energy sphere rather than a flat circle.
   */

  // Darker back hemisphere gives the orb depth without covering the skin.
  const back=ctx.createRadialGradient(
    cx+r*.30,cy+r*.20,5,
    cx,cy,r
  );
  back.addColorStop(0,"rgba(45,50,145,0)");
  back.addColorStop(.48,"rgba(70,85,210,.025)");
  back.addColorStop(.74,"rgba(82,78,210,.10)");
  back.addColorStop(.93,"rgba(55,65,180,.20)");
  back.addColorStop(1,"rgba(35,42,130,.05)");
  ctx.fillStyle=back;
  ctx.beginPath();
  ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.fill();

  // Bright front hemisphere is offset toward the upper-left like glass lighting.
  const front=ctx.createRadialGradient(
    cx-r*.30,cy-r*.34,2,
    cx-r*.08,cy-r*.10,r*.92
  );
  front.addColorStop(0,"rgba(235,253,255,.20)");
  front.addColorStop(.16,"rgba(120,238,255,.10)");
  front.addColorStop(.48,"rgba(105,145,255,.035)");
  front.addColorStop(.72,"rgba(165,100,255,.045)");
  front.addColorStop(1,"rgba(85,100,230,0)");
  ctx.fillStyle=front;
  ctx.beginPath();
  ctx.arc(cx,cy,r-1,0,Math.PI*2);
  ctx.fill();

  ctx.globalCompositeOperation="lighter";

  // Strong spherical rim: brighter on upper-left, dimmer on lower-right.
  const rim=ctx.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
  rim.addColorStop(0,"rgba(184,250,255,.82)");
  rim.addColorStop(.28,"rgba(94,225,255,.62)");
  rim.addColorStop(.58,"rgba(115,135,255,.38)");
  rim.addColorStop(.82,"rgba(177,105,255,.48)");
  rim.addColorStop(1,"rgba(85,92,225,.25)");
  ctx.strokeStyle=rim;
  ctx.lineWidth=1.7;
  ctx.shadowColor="#78dfff";
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (9);
  ctx.beginPath();
  ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.stroke();

  // Equator: back half is faint, front half is brighter.
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5);
  ctx.lineWidth=1.1;
  ctx.strokeStyle="rgba(125,130,255,.20)";
  ctx.beginPath();
  ctx.ellipse(cx,cy,r*.96,r*.29,0,Math.PI,Math.PI*2);
  ctx.stroke();

  ctx.strokeStyle="rgba(104,236,255,.48)";
  ctx.beginPath();
  ctx.ellipse(cx,cy,r*.96,r*.29,0,0,Math.PI);
  ctx.stroke();

  // Curved latitude bands reinforce the spherical volume.
  ctx.lineWidth=.75;
  ctx.strokeStyle="rgba(142,183,255,.19)";
  ctx.beginPath();
  ctx.ellipse(cx,cy-r*.27,r*.78,r*.16,0,0,Math.PI*2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx,cy+r*.27,r*.78,r*.16,0,0,Math.PI*2);
  ctx.stroke();

  // Vertical meridian gives a globe-like 3D curvature.
  ctx.strokeStyle="rgba(170,120,255,.17)";
  ctx.beginPath();
  ctx.ellipse(cx,cy,r*.30,r*.96,0,0,Math.PI*2);
  ctx.stroke();

  // Moving glass specular highlight on the sphere surface.
  const shineAngle=t*.55;
  const hx=cx-r*.34+Math.cos(shineAngle)*5;
  const hy=cy-r*.38+Math.sin(shineAngle)*3;
  const shine=ctx.createRadialGradient(hx,hy,0,hx,hy,r*.28);
  shine.addColorStop(0,"rgba(255,255,255,.62)");
  shine.addColorStop(.18,"rgba(185,250,255,.28)");
  shine.addColorStop(.55,"rgba(120,220,255,.07)");
  shine.addColorStop(1,"rgba(120,220,255,0)");
  ctx.fillStyle=shine;
  ctx.shadowBlur=0;
  ctx.beginPath();
  ctx.ellipse(hx,hy,r*.24,r*.13,-.65,0,Math.PI*2);
  ctx.fill();

  // A few stars sit on different apparent depths of the sphere.
  const starColors=["#7cecff","#9eaaff","#c491ff","#72f4ff"];
  for(let i=0;i<4;i++){
    const a=t*(.42+i*.025)+i*Math.PI/2;
    const depth=.55+.45*Math.sin(a);
    const sx=cx+Math.cos(a)*r*(.68+.12*depth);
    const sy=cy+Math.sin(a)*r*.45;
    const size=1.8+depth*1.8;
    ctx.globalAlpha=.30+depth*.52;
    ctx.fillStyle=starColors[i];
    ctx.shadowColor=starColors[i];
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5+depth*6);
    ctx.fillRect(sx-.55,sy-size,1.1,size*2);
    ctx.fillRect(sx-size,sy-.55,size*2,1.1);
  }

  ctx.restore();
}
function drawStarlightCharacterSkin(x,y) {
  const t=(starlightRenderNowMs || gameplayNow())/1000;
  ctx.save();

  // Celestial boots: deep cosmic pearl with luminous soles.
  const boot=ctx.createLinearGradient(x,y+34,x+29,y+49);
  boot.addColorStop(0,"#4c3f86");
  boot.addColorStop(.35,"#91efff");
  boot.addColorStop(.62,"#f3aee5");
  boot.addColorStop(1,"#30245d");
  ctx.fillStyle=boot;
  ctx.shadowColor="#a8f7ff";
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (7);
  ctx.fillRect(x+4,y+35,8,13);
  ctx.fillRect(x+17,y+35,8,13);

  const sole=ctx.createLinearGradient(x,y+45,x+29,y+49);
  sole.addColorStop(0,"#9ff7ff");
  sole.addColorStop(.30,"#fffce9");
  sole.addColorStop(.58,"#ffb5eb");
  sole.addColorStop(.80,"#fff0aa");
  sole.addColorStop(1,"#c8b6ff");
  ctx.fillStyle=sole;
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (9);
  ctx.fillRect(x+2,y+45,11,4);
  ctx.fillRect(x+17,y+45,11,4);

  // Main outfit: strongly pearlescent fabric matching the Celestial chest.
  const shirt=ctx.createLinearGradient(
    x+Math.sin(t*.8)*8,y+13,
    x+29+Math.cos(t*.8)*8,y+39
  );
  shirt.addColorStop(0,"#92f5ff");
  shirt.addColorStop(.20,"#fffdf0");
  shirt.addColorStop(.42,"#ffb3e9");
  shirt.addColorStop(.64,"#fff0a8");
  shirt.addColorStop(.82,"#c7b4ff");
  shirt.addColorStop(1,"#9cf4ff");
  ctx.fillStyle=shirt;
  ctx.shadowColor=pearlescentColor(12,1);
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12);
  ctx.fillRect(x+3,y+15,23,22);

  // Iridescent diagonal sheen that slowly travels across the clothes.
  const sheenX=((t*22)%42)-10;
  const sheen=ctx.createLinearGradient(x+sheenX,y+15,x+sheenX+12,y+37);
  sheen.addColorStop(0,"rgba(255,255,255,0)");
  sheen.addColorStop(.48,"rgba(255,255,255,.82)");
  sheen.addColorStop(.52,"rgba(255,250,210,.72)");
  sheen.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle=sheen;
  ctx.fillRect(x+3,y+15,23,22);

  // Celestial sleeve / sash.
  const sleeve=ctx.createLinearGradient(x,y+17,x+8,y+36);
  sleeve.addColorStop(0,"#ffb5eb");
  sleeve.addColorStop(.45,"#fff5c2");
  sleeve.addColorStop(1,"#91efff");
  ctx.fillStyle=sleeve;
  ctx.fillRect(x,y+18,7,17);

  // Chest constellation emblem.
  ctx.shadowColor="#fff";
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (7);
  ctx.fillStyle="#fffde5";
  ctx.fillRect(x+13.7,y+20,1.6,10);
  ctx.fillRect(x+9.5,y+24.2,10,1.6);
  ctx.fillStyle="#fff";
  ctx.fillRect(x+11,y+22,2,2);
  ctx.fillRect(x+18,y+18,1.5,1.5);
  ctx.fillRect(x+20,y+31,1.5,1.5);

  // Pearl-tinted face with a cool celestial highlight.
  const face=ctx.createLinearGradient(x+6,y,x+23,y+17);
  face.addColorStop(0,"#ffe0ca");
  face.addColorStop(.48,"#fff0df");
  face.addColorStop(1,"#e8d9ff");
  ctx.fillStyle=face;
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5);
  ctx.shadowColor="#d9faff";
  ctx.fillRect(x+6,y,17,17);

  // CELESTIAL HAIR: deep-space base so it contrasts with the bright clothes.
  // The animated cyan/violet/pearl streaks make it look star-forged.
  const hair=ctx.createLinearGradient(x+4,y-1,x+25,y+15);
  hair.addColorStop(0,"#090d32");
  hair.addColorStop(.28,"#25205d");
  hair.addColorStop(.52,"#563b88");
  hair.addColorStop(.72,"#347ca7");
  hair.addColorStop(.88,"#9cefff");
  hair.addColorStop(1,"#efe8ff");
  ctx.fillStyle=hair;
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (9);
  ctx.shadowColor="#758dff";

  // Fuller Celestial hairstyle with a crown-like swept silhouette.
  ctx.fillRect(x+4,y-1,21,7);
  ctx.fillRect(x+4,y+4,6,10);
  ctx.fillRect(x+21,y+4,4,8);
  ctx.fillRect(x+7,y-3,4,4);
  ctx.fillRect(x+13,y-4,5,5);
  ctx.fillRect(x+19,y-2,4,4);

  // Animated pearlescent comet streaks through the dark hair.
  const hairShift=(Math.sin(t*2.1)+1)*.5;
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (6);
  ctx.fillStyle="rgba(125,239,255,"+(.55+.3*hairShift)+")";
  ctx.fillRect(x+7,y,2,8);
  ctx.fillStyle="rgba(205,164,255,"+(.48+.28*(1-hairShift)) +")";
  ctx.fillRect(x+14,y-2,2,7);
  ctx.fillStyle="rgba(255,249,218,.72)";
  ctx.fillRect(x+20,y,1.5,5);

  // Tiny constellation points embedded in the hair.
  const hairStars=[
    [8,2],[13,1],[18,3],[22,1],[9,8]
  ];
  ctx.fillStyle="#fff";
  ctx.shadowColor="#bdf7ff";
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (7);
  for(const p of hairStars){
    ctx.fillRect(x+p[0],y+p[1],1.25,1.25);
  }

  // Bright Celestial star crown/pin.
  ctx.fillStyle="#fff6b5";
  ctx.shadowColor="#fff";
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (10);
  ctx.fillRect(x+20,y-3,1.4,7);
  ctx.fillRect(x+17.2,y-.2,7,1.4);

  // Eyes become luminous violet/cyan instead of plain black.
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5);
  ctx.fillStyle="#55efff";
  ctx.fillRect(x+11,y+8,3,3);
  ctx.fillStyle="#d99cff";
  ctx.fillRect(x+18,y+8,3,3);
  ctx.fillStyle="#fff";
  ctx.fillRect(x+12,y+8,1,1);
  ctx.fillRect(x+19,y+8,1,1);

  ctx.restore();
}

function drawStudent() {
  drawCelestialPremiumAura();
  if(typeof extrasDrawPlayerAura==='function')extrasDrawPlayerAura();

  const x = student.x;
  const y = student.y;

  if (student.dashDuration > 0 || student.dashFlash > 0) {
    ctx.save();
    ctx.globalAlpha = starlightEquipped() ? 0.48 : 0.22;
    if(starlightEquipped()){
      const dashPearl=ctx.createLinearGradient(
        x-student.facing*70,y,
        x+student.w,y+student.h
      );
      dashPearl.addColorStop(0,"rgba(120,240,255,.20)");
      dashPearl.addColorStop(.25,"rgba(155,245,255,.95)");
      dashPearl.addColorStop(.50,"rgba(255,175,235,.95)");
      dashPearl.addColorStop(.72,"rgba(255,240,165,.92)");
      dashPearl.addColorStop(1,"rgba(190,175,255,.82)");
      ctx.fillStyle=dashPearl;
      ctx.shadowColor=pearlescentColor(7,1);
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12);
    }else{
      ctx.fillStyle="#55f7ff";
    }
    for (let i = 1; i <= 5; i++) {
      ctx.fillRect(
        x - student.facing * i * 13,
        y + 8,
        student.w,
        student.h - 12
      );
      ctx.globalAlpha *= 0.74;
    }
    ctx.restore();
  }


  ctx.fillStyle =
    "rgba(0,0,0,.35)";

  ctx.fillRect(
    x + 2,
    y + student.h + 2,
    student.w - 4,
    5
  );

  // Player 2 has a dedicated pixel-art sprite, independent of Player 1's skin.
  if (renderingPlayerTwo) {
    ctx.save();
    if (student.facing < 0) {
      ctx.translate(x * 2 + student.w, 0);
      ctx.scale(-1, 1);
    }
    // Navy boots and teal trousers.
    ctx.fillStyle = '#182c55';
    ctx.fillRect(x+4,y+36,9,12);
    ctx.fillRect(x+18,y+36,9,12);
    ctx.fillStyle = '#35e5d3';
    ctx.fillRect(x+4,y+45,11,5);
    ctx.fillRect(x+17,y+45,12,5);
    // Purple jacket, cyan central stripe and gold shoulder plates.
    ctx.fillStyle = '#6438bd';
    ctx.fillRect(x+3,y+17,25,21);
    ctx.fillStyle = '#aa79ff';
    ctx.fillRect(x+6,y+19,19,5);
    ctx.fillStyle = '#32e8ed';
    ctx.fillRect(x+13,y+20,5,18);
    ctx.fillStyle = '#f8c84d';
    ctx.fillRect(x,y+18,7,7);
    ctx.fillRect(x+25,y+18,5,7);
    // Dark gloves.
    ctx.fillStyle = '#2b235a';
    ctx.fillRect(x,y+25,6,11);
    ctx.fillRect(x+25,y+25,5,11);
    // Face and distinctive swept blue hair.
    ctx.fillStyle = '#eab997';
    ctx.fillRect(x+7,y+5,17,13);
    ctx.fillStyle = '#174e9e';
    ctx.fillRect(x+5,y+1,21,7);
    ctx.fillRect(x+7,y-3,15,6);
    ctx.fillRect(x+3,y+4,6,7);
    ctx.fillStyle = '#54ddff';
    ctx.fillRect(x+10,y-2,10,3);
    // Eyes and a small visor.
    ctx.fillStyle = '#151b39';
    ctx.fillRect(x+17,y+10,5,3);
    ctx.fillStyle = '#5dfaff';
    ctx.fillRect(x+18,y+10,3,2);
    ctx.restore();
    return;
  }

  // Unlocked skins replace the character art even while Starlight is
  // equipped. Starlight's aura, trail, sound, and special effects remain.
  if (expansionSkin && EXPANSION_SKINS[expansionSkin]) {
    expansionDrawSkin();
    return;
  }

  // Starlight retains its own celestial character when no skin is chosen.
  if (starlightEquipped()) {
    /*
     * CELESTIAL DIRECTION FACING
     *
     * The Celestial skin's original artwork faces right. When the student
     * moves left, mirror ONLY the character skin around its own center.
     * Moving right restores the original right-facing artwork.
     *
     * student.facing is already updated by the movement controls and is also
     * preserved while jumping/dashing, so Celestial now visibly turns in the
     * direction the player is traveling.
     */
    if (student.facing < 0) {
      ctx.save();

      // Mirror around the student's own horizontal center.
      ctx.translate(
        x * 2 + student.w,
        0
      );
      ctx.scale(-1, 1);

      drawStarlightCharacterSkin(x, y);

      ctx.restore();
    } else {
      drawStarlightCharacterSkin(x, y);
    }

    return;
  }

  // The standard (non-Celestial) student also faces the direction of travel.
  // Mirror only the character artwork, not the dash trail or ground shadow.
  ctx.save();
  if (student.facing < 0) {
    ctx.translate(x * 2 + student.w, 0);
    ctx.scale(-1, 1);
  }

  ctx.fillStyle =
    "#1a2244";

  ctx.fillRect(
    x + 4,
    y + 35,
    8,
    13
  );

  ctx.fillRect(
    x + 17,
    y + 35,
    8,
    13
  );


  ctx.fillStyle =
    "#ffdf64";

  ctx.fillRect(
    x + 2,
    y + 45,
    11,
    4
  );

  ctx.fillRect(
    x + 17,
    y + 45,
    11,
    4
  );


  ctx.fillStyle =
    student.color;

  ctx.fillRect(
    x + 3,
    y + 15,
    23,
    22
  );


  ctx.fillStyle =
    renderingPlayerTwo ? "#c64a99" : "#ff9d3f";

  ctx.fillRect(
    x,
    y + 18,
    7,
    17
  );


  ctx.fillStyle =
    "#ffd1b3";

  ctx.fillRect(
    x + 6,
    y,
    17,
    17
  );


  ctx.fillStyle =
    "#502f2b";

  ctx.fillRect(
    x + 5,
    y,
    19,
    6
  );

  ctx.fillRect(
    x + 5,
    y + 5,
    5,
    7
  );


  ctx.fillStyle =
    "#111";

  ctx.fillRect(
    x + 11,
    y + 8,
    3,
    3
  );

  ctx.fillRect(
    x + 18,
    y + 8,
    3,
    3
  );

  ctx.restore();

  // The standard student appears only when no full-character skin is equipped.
  }


/* ============================================================
   DRAW TEACHER
============================================================ */


/*
 * SURVIVAL PLAYER STATUS BARS
 * Two compact bars float above the player: Health and current weapon ammo.
 */
// Griffpatch-inspired silky health display: continuous red-to-green hue and
// frame-rate-independent visual interpolation. Never changes actual health.
const silkyHealthVisuals = Object.create(null);
function silkyHealthBar(key, actualRatio) {
  const target = Math.max(0, Math.min(1, Number(actualRatio) || 0));
  const now = performance.now();
  let state = silkyHealthVisuals[key];
  if (!state || now - state.time > 1200 || now < state.time) {
    state = silkyHealthVisuals[key] = {ratio:target, time:now};
  } else {
    const dt = Math.min(0.1, Math.max(0, (now - state.time) / 1000));
    state.ratio += (target - state.ratio) * (1 - Math.exp(-dt * 13));
    if (Math.abs(state.ratio - target) < 0.0005) state.ratio = target;
    state.time = now;
  }
  // 0 HP = red, 50% = golden yellow, full HP = bright green.
  const hue = Math.round(125 * state.ratio);
  return {ratio:state.ratio, color:`hsl(${hue}, 91%, 53%)`};
}

// A dedicated charge row, shared by solo and multiplayer HUDs.
// y is the top of the row; its complete background and text fit in 12px.
function drawBowChargeStatusRow(centerX, y, width, startedAt) {
  const now=gameplayNow();
  const progress=bowChargeProgress(startedAt,now);
  const left=centerX-width/2;
  ctx.save();
  ctx.shadowBlur=0;
  ctx.fillStyle='#152035';ctx.fillRect(left-1,y,width+2,12);
  ctx.fillStyle=progress>=1?'#fff1a6':'#ffb36a';
  ctx.fillRect(left,y+1,width*progress,10);
  ctx.strokeStyle='#ffffff';ctx.lineWidth=1;
  ctx.strokeRect(left-.5,y+.5,width+1,11);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 10px monospace';
  ctx.lineWidth=2;ctx.strokeStyle='#152035';
  const label=bowChargePercent(startedAt,now)+'%';
  ctx.strokeText(label,centerX,y+6);ctx.fillStyle='#ffffff';ctx.fillText(label,centerX,y+6);
  ctx.restore();
}

function drawPlayerStatusBars() {
  if (!survivalModeActive()) return;

  const weapon = currentSurvivalWeapon();
  const centerX = student.x + student.w / 2;

  const barW = 86;
  const barH = 8;
  const gap = 4;
  const left = centerX - barW / 2;
  const chargingBow = survivalWeaponKey === 'bow' && bowChargeStartedAt >= 0 && survivalReloadTimer <= 0;
  // If the extra row would run off the top of the arena, move the whole
  // status stack below the player instead of drawing over the other bars.
  const healthY = chargingBow && student.y < 58 ? student.y + student.h + 29 : student.y - 38;
  const ammoY = healthY + barH + gap;
  const reserveY = ammoY + barH + gap;

  const health =
    Math.max(
      0,
      Math.min(
        survivalMaxHealth(),
        Number(student.health) || 0
      )
    );
  const healthRatio =
    survivalMaxHealth() > 0
      ? health / survivalMaxHealth()
      : 0;

  const noReload = !!weapon.noReload;
  const ammoMax = Math.max(1, Number(weapon.mag) || 1);
  const ammo =
    Math.max(
      0,
      Math.min(ammoMax, Number(survivalAmmo) || 0)
    );
  const ammoRatio =
    noReload ? 1 : ammo / ammoMax;

  ctx.save();

  if(chargingBow)drawBowChargeStatusRow(centerX,healthY-17,barW,bowChargeStartedAt);

  // Health bar.
  ctx.fillStyle = "rgba(3,7,15,.88)";
  ctx.fillRect(left - 1, healthY - 1, barW + 2, barH + 2);

  const silkyHealth = silkyHealthBar('survival-p1', healthRatio);
  ctx.fillStyle = silkyHealth.color;
  ctx.fillRect(left, healthY, barW * silkyHealth.ratio, barH);


  // Ammo bar.
  ctx.fillStyle = "rgba(3,7,15,.88)";
  ctx.fillRect(left - 1, ammoY - 1, barW + 2, barH + 2);

  ctx.fillStyle =
    survivalReloadTimer > 0
      ? "#ffd84d"
      : ammoRatio <= 0.20 && !noReload
        ? "#ff6b6b"
        : "#66d9ff";
  ctx.fillRect(left, ammoY, barW * ammoRatio, barH);

  // Matching reserve bar: violet when stocked, muted when empty.
  // The Infinite Ammo modifier displays a full reserve bar.
  const infiniteReserve = survivalModifier('infiniteAmmo');
  const reserveCapacity = Math.max(0, chestAmmoSupply(survivalWeaponKey) - (Number(weapon.mag) || 0));
  const reserveAmount = Math.max(0, Number(survivalReserveAmmo) || 0);
  const reserveRatio = infiniteReserve || weapon.noReload ? 1 :
    reserveCapacity > 0 ? Math.min(1, reserveAmount / reserveCapacity) : 0;
  ctx.fillStyle = 'rgba(3,7,15,.88)';
  ctx.fillRect(left - 1, reserveY - 1, barW + 2, barH + 2);
  ctx.fillStyle = reserveRatio <= 0.20 && !infiniteReserve && !weapon.noReload ? '#a27698' : '#bb8cff';
  ctx.fillRect(left, reserveY, barW * reserveRatio, barH);
  ctx.restore();
}

function drawTeacher() {

  const x = teacher.x;
  const y = teacher.y;

  /*
   * Each teacher has a distinct outfit color so the five AI roles are
   * recognizable at a glance without adding floating labels to the screen.
   */
  const teacherOutfits = [
    { normal:"#49254b", enraged:"#8f1515" }, // #1 purple
    { normal:"#174b8f", enraged:"#8f1515" }, // #2 blue
    { normal:"#237a46", enraged:"#8f1515" }, // #3 green
    { normal:"#b36a18", enraged:"#8f1515" }, // #4 orange
    { normal:"#8b2fa8", enraged:"#8f1515" }  // #5 bright violet
  ];

  const outfit =
    teacherOutfits[
      Math.max(
        0,
        Math.min(
          4,
          ((teacher.displayTeacherNumber || teacher.teacherNumber || 1) - 1) % 5
        )
      )
    ];


  ctx.save();

  /*
   * Mini teachers use a smaller physics body (35 x 38), but the normal
   * teacher artwork is 64 x 62. Scale ONLY the artwork to the mini body;
   * otherwise its feet extend below the collision box and clip into floors.
   * The class labels and health bar are drawn afterward at normal scale.
   */
  if (teacher.splitChild) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(teacher.w / 64, teacher.h / 62);
    ctx.translate(-x, -y);
  }

  /*
   * SCOUT DODGE TINT:
   * While dodge immunity is active, make the Scout itself dramatically
   * grayer/darker so the dodge state is unmistakable.
   */
  const scoutDodgeTintActive =
    survivalModeActive() &&
    teacher.scout &&
    gameplayNow() / 1000 < (teacher.scoutDodgeUntil || 0);

  if (scoutDodgeTintActive) {
    ctx.filter = "grayscale(92%) brightness(0.72)";
  }


  /*
   * SCOUT DODGE AURA:
   * The normal teacher aura also becomes gray while a Scout's dodge
   * immunity is active instead of keeping the usual pink/red tint.
   */
  ctx.fillStyle =
    scoutDodgeTintActive
      ? "rgba(155,160,170,.24)"
      : (
          teacher.enraged
            ? "rgba(255,0,0,.22)"
            : "rgba(255,47,102,.12)"
        );

  ctx.fillRect(
    x - 15,
    y - 15,
    teacher.w + 30,
    teacher.h + 30
  );


  /*
   * CLASS-MATCHING CLOTHING:
   * In Survival Mode, the teacher's shirt uses the exact same color as
   * the class title above its head. Classic Mode keeps the original
   * teacher-number outfit colors.
   */
  const classClothingColor =
    teacher.shield ? "#55a9ff" : teacher.splitter ? "#ff8fbd" :
    teacher.dodger ? "#ffae42" : teacher.protector ? "#49dfff" : teacher.phantomTeacher ? "#b6a7ed" : teacher.speedster ? "#f9e17b" : teacher.splitChild ? "#ffbdde" :
    teacher.commander
      ? "#d92f2f"
      : teacher.runner
        ? "#65f6ff"
      : teacher.chipper
        ? "#ffd75e"
        : teacher.tank
          ? "#ff7a59"
          : teacher.scout
            ? "#7dff8a"
            : teacher.hunter
              ? "#ff4dbe"
              : teacher.teleporter
                ? "#b66cff"
                : "#ffffff";

  if (survivalModeActive() && teacher.dodger && teacher.dodgerTimer > 0) {
    ctx.save();ctx.strokeStyle='rgba(255,174,66,.8)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(x+teacher.w/2-13,y-3);
    ctx.lineTo(x+teacher.w/2,y-12);ctx.lineTo(x+teacher.w/2+13,y-3);ctx.stroke();ctx.restore();
  }
  ctx.fillStyle =
    survivalModeActive()
      ? classClothingColor
      : (
          teacher.enraged
            ? outfit.enraged
            : outfit.normal
        );

  ctx.fillRect(
    x + 8,
    y + 28,
    45,
    27
  );


  ctx.fillStyle =
    "#ffd0b2";

  ctx.fillRect(
    x,
    y + 30,
    10,
    23
  );

  ctx.fillRect(
    x + 52,
    y + 30,
    10,
    23
  );


  ctx.fillRect(
    x - 2,
    y + 48,
    11,
    8
  );

  ctx.fillRect(
    x + 53,
    y + 48,
    11,
    8
  );


  ctx.fillStyle =
    "#ffd0b2";

  ctx.fillRect(
    x + 12,
    y + 4,
    38,
    28
  );


  ctx.fillStyle =
    "#17121e";

  ctx.fillRect(
    x + 7,
    y,
    48,
    13
  );

  ctx.fillRect(
    x + 3,
    y + 8,
    12,
    32
  );

  ctx.fillRect(
    x + 47,
    y + 8,
    12,
    32
  );


  ctx.fillStyle =
    "#fff";

  ctx.fillRect(
    x + 17,
    y + 14,
    8,
    6
  );

  ctx.fillRect(
    x + 36,
    y + 14,
    8,
    6
  );


  ctx.fillStyle =
    teacher.enraged
      ? "#ff2020"
      : "#ff174f";

  ctx.fillRect(
    x + 19,
    y + 15,
    4,
    4
  );

  ctx.fillRect(
    x + 38,
    y + 15,
    4,
    4
  );


  ctx.fillStyle =
    "#111";

  ctx.fillRect(
    x + 15,
    y + 10,
    12,
    4
  );

  ctx.fillRect(
    x + 35,
    y + 10,
    12,
    4
  );


  ctx.fillStyle =
    teacher.enraged
      ? "#5f0000"
      : "#3b1022";

  ctx.fillRect(
    x + 24,
    y + 23,
    16,
    5
  );


  ctx.fillStyle =
    "#ffdf64";

  ctx.fillRect(
    x + 58,
    y + 28,
    6,
    34
  );


  ctx.fillStyle =
    "#7d5720";

  ctx.fillRect(
    x + 58,
    y + 29,
    2,
    32
  );

  // Return to world coordinates before drawing labels and health indicators.
  if (teacher.splitChild) ctx.restore();

  /*
   * Keep the floating class tag and dodge shield in their normal colors.
   * Only the teacher sprite is gray-tinted.
   */
  ctx.filter = "none";

  /*
   * SURVIVAL-ONLY CLASS TAGS.
   * Classic "Escape the Scary Teacher" intentionally shows no class label
   * because classes do not exist in that mode.
   */
  if (survivalModeActive() && !(expansionMode === 'lab' && teacher.labDummy)) {
    /*
     * TEACHER CLASS TAG
     * Show the teacher's permanent class above its head:
     * RUNNER, CHIPPER, TANK, SCOUT, HUNTER, or NORMAL.
     */
    const teacherClassLabel =
      teacher.commander ? "COMMANDER" :
      teacher.shield ? "SHIELD" :
      teacher.splitter ? "SPLITTER" :
      teacher.dodger ? "DODGER" : teacher.protector ? "HOLODOME" : teacher.phantomTeacher ? "VOIDGHOST" : teacher.speedster ? "SPEEDSTER" :
      teacher.splitChild ? "MINI" :
      teacher.runner ? "RUNNER" :
      teacher.chipper ? "CHIPPER" :
      teacher.tank ? "TANK" :
      teacher.scout ? "SCOUT" :
      teacher.hunter ? "HUNTER" :
      teacher.teleporter ? "TELEPORTER" :
      "NORMAL";

    ctx.save();
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const classTagPadding = 6;
    const classTagHeight = 16;
    const classTagWidth =
      Math.max(
        48,
        ctx.measureText(teacherClassLabel).width + classTagPadding * 2
      );
    const classTagX =
      x + teacher.w / 2 - classTagWidth / 2;
    const classTagY = y - 38;

    ctx.fillStyle = "rgba(5,8,18,.88)";
    ctx.fillRect(
      classTagX,
      classTagY,
      classTagWidth,
      classTagHeight
    );

    ctx.lineWidth = 2;
    ctx.strokeStyle = classClothingColor;
    ctx.strokeRect(
      classTagX,
      classTagY,
      classTagWidth,
      classTagHeight
    );

    ctx.fillStyle = classClothingColor;
    ctx.fillText(
      teacherClassLabel,
      x + teacher.w / 2,
      classTagY + classTagHeight / 2 + 0.5
    );
    ctx.restore();

  }

  // Practice dummies have no teacher-number tag in the Weapon Lab.
  if (!(expansionMode === 'lab' && teacher.labDummy)) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,.88)";
  ctx.fillStyle = teacher.enraged ? "#ff7070" : "#ffffff";
  const teacherLabel =
    "#" + (teacher.displayTeacherNumber || teacher.teacherNumber || 1);
  ctx.strokeText(teacherLabel, x + teacher.w / 2, y - 7);
  ctx.fillText(teacherLabel, x + teacher.w / 2, y - 7);
  ctx.restore();
  }

  /*
   * SCOUT DODGE SHIELD:
   * Show a pulsing shield at the Scout's bottom-left while its successful
   * dodge immunity is active.
   */
  if (
    survivalModeActive() &&
    teacher.scout &&
    gameplayNow() / 1000 < (teacher.scoutDodgeUntil || 0)
  ) {
    const pulse = 0.78 + 0.22 * Math.sin(gameplayNow() / 85);
    const shieldX = x - 8;
    const shieldY = y + teacher.h - 15;

    ctx.save();
    ctx.translate(shieldX, shieldY);
    ctx.globalAlpha = 0.86 + pulse * 0.14;
    ctx.shadowColor = "#7dff8a";
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (8 + pulse * 5);

    ctx.fillStyle = "rgba(4,12,12,.82)";
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#7dff8a";
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(7, -5);
    ctx.lineTo(6, 2);
    ctx.lineTo(3, 7);
    ctx.lineTo(0, 10);
    ctx.lineTo(-3, 7);
    ctx.lineTo(-6, 2);
    ctx.lineTo(-7, -5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#eafff0";
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, -3);
    ctx.lineTo(3, 2);
    ctx.lineTo(0, 6);
    ctx.lineTo(-3, 2);
    ctx.lineTo(-4, -3);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  /*
   * TELEPORT WARNING:
   * One full second of a pulsing purple target/ring appears before either
   * Teleporter jump.
   */
  if (
    survivalModeActive() &&
    teacher.teleporter &&
    (
      teacher.teleporterState === "approachWarning" ||
      teacher.teleporterState === "retreatWarning"
    )
  ) {
    const warningProgress =
      1 - Math.max(
        0,
        Math.min(
          1,
          (teacher.teleporterWarningTimer || 0) /
          TELEPORTER_WARNING_TIME
        )
      );
    const pulse = 0.5 + 0.5 * Math.sin(gameplayNow() / 70);
    const cx = x + teacher.w / 2;
    const cy = y + teacher.h / 2;

    ctx.save();
    ctx.globalAlpha = 0.58 + pulse * 0.34;
    ctx.strokeStyle = "#d9a8ff";
    ctx.fillStyle = "rgba(182,108,255,.16)";
    ctx.shadowColor = "#b66cff";
    ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12 + pulse * 10);
    ctx.lineWidth = 3;

    const radius = 24 + warningProgress * 18;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - radius - 8, cy);
    ctx.lineTo(cx + radius + 8, cy);
    ctx.moveTo(cx, cy - radius - 8);
    ctx.lineTo(cx, cy + radius + 8);
    ctx.stroke();

    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#f2dcff";
    ctx.fillText(
      formatGameStat(teacher.teleporterWarningTimer || 0) + "s",
      cx,
      y - 43
    );

    ctx.restore();
  }

  if (survivalModeActive() && !(expansionMode === 'lab' && teacher.labDpsDummy)) {
    const maxHp =
      Number(teacher.maxHp) || SURVIVAL_TEACHER_HEALTH;
    const hp =
      Math.max(0, Math.min(maxHp, Number(teacher.hp) || 0));
    const ratio = hp / maxHp;

    ctx.fillStyle = "rgba(0,0,0,.72)";
    ctx.fillRect(x + 5, y - 2, teacher.w - 10, 5);

    ctx.fillStyle =
      ratio > .55
        ? "#5ef2d6"
        : ratio > .25
          ? "#ffd84d"
          : "#ff477e";

    ctx.fillRect(
      x + 6,
      y - 1,
      (teacher.w - 12) * ratio,
      3
    );
  }


  if (teacher.shield && !teacher.shieldBroken) {
    ctx.fillStyle = (teacher.shieldFlash||0)>0 ? "#ffffff" : "#66caff";
    const side=teacher.shieldFacing>0 ? x+teacher.w+3 : x-9;
    ctx.fillRect(side,y+8,7,teacher.h-14);

    // Separate blue shield HP bar, just above the regular health bar.
    const shieldRatio = Math.max(0, Math.min(1,
      teacher.shieldHp / (teacher.shieldMaxHp || 1000)));
    ctx.fillStyle = "rgba(0,0,0,.8)";
    ctx.fillRect(x+5,y-10,teacher.w-10,5);
    ctx.fillStyle = "#66caff";
    ctx.fillRect(x+6,y-9,(teacher.w-12)*shieldRatio,3);
  }
  ctx.restore();

}


/* ============================================================
   DRAW TARGET
============================================================ */

function drawTeacherTarget() {

  if (
    teacher.targetPlatform < 0 ||
    teacher.targetPlatform >= platforms.length
  ) {
    return;
  }

  let p;


  if (
    teacher.targetPlatform === 0 &&
    teacher.targetFloorSection >= 0
  ) {

    p =
      floorNavigation[
        teacher.targetFloorSection
      ];

  } else {

    p =
      platforms[
        teacher.targetPlatform
      ];

  }


  ctx.save();

  ctx.globalAlpha = 0.25;

  ctx.fillStyle =
    "#ff477e";

  ctx.fillRect(
    p.x,
    p.y - 5,
    p.w,
    4
  );

  ctx.restore();

}


/* ============================================================
   EFFECTS
============================================================ */

// The CRT scanlines and vignette never change during gameplay.
const postFXCanvas = document.createElement("canvas");
postFXCanvas.width = W;
postFXCanvas.height = H;
const postFXCtx = postFXCanvas.getContext("2d");
(function buildPostFXCache() {
  postFXCtx.fillStyle = "rgba(255,255,255,.025)";
  for (let y = 0; y < H; y += 5) postFXCtx.fillRect(0,y,W,1);
  const vignette = postFXCtx.createRadialGradient(W/2,H/2,180,W/2,H/2,650);
  vignette.addColorStop(0,"rgba(0,0,0,0)");
  vignette.addColorStop(1,"rgba(0,0,0,.45)");
  postFXCtx.fillStyle = vignette;
  postFXCtx.fillRect(0,0,W,H);
})();

function drawEffects() {
  if (performanceMode) return;
  ctx.drawImage(postFXCanvas,0,0);
}


/* ============================================================
   DRAW
============================================================ */

function draw() {
  starlightRenderNowMs = gameplayNow();
  // Fully replace the previous frame, including weapon silhouettes. This
  // prevents a previous gun from lingering after switching or facing left.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);

  if (!drawCachedBackground()) {
    drawBackground();
  }

  drawStarlightSky();
  drawCachedPlatforms();

  drawJumpPads();
  drawSurvivalArenaGadgets();
  drawSurvivalWeaponChests();
  drawSurvivalSupplyCrates();
  if (bossModeActive()) drawBossHealthCrates();

  /*
   * Classic Mode keeps the existing teacher spawn warning.
   * Survival Mode spawns teachers with no warning/animation.
   */
  if (!survivalModeActive() && !duelActive()) {
    drawTeacherSpawnAnimation();
  }

  if (survivalModeActive()) for (const p of teachers) {
    if (p.protector && p.hp > 0) drawProtectorDome(p);
  }
  for (const currentTeacher of teachers) {

    teacher = currentTeacher;

    /*
     * Offscreen teachers still receive their full AI/physics update.
     * We only skip canvas work when the entire sprite is outside the view.
     */
    if (
      currentTeacher.x + currentTeacher.w < 0 ||
      currentTeacher.x > W ||
      currentTeacher.y + currentTeacher.h < 0 ||
      currentTeacher.y > H
    ) {
      continue;
    }

    if (bossModeActive() && currentTeacher.bossType) drawBossTeacher(currentTeacher);
    else if (bossModeActive() && currentTeacher.bossHelper) drawBossHelper(currentTeacher);
    else { drawTeacherTarget(); drawTeacher(); }

  }

  drawStarlightPlayerEffects();
  // Merciless Veil: no character, shadow, aura or dash ghost at all.
  if (!(coopActive() && p1RespawnTimer > 0) && !bossPlayerInvisible(1)) {
    ctx.save();
    drawStudent();
    ctx.restore();
  }
  drawMultiplayerPlayer();
  drawCommanderKillShields();
  if (!multiplayerActive() && !bossPlayerInvisible(1)) drawPlayerStatusBars();
  drawCompactMultiplayerStatus();
  drawCoopRespawnWarning();
  drawSurvivalCombat();
  if (bossModeActive()) drawBossFightEffects();
  drawHeldPlayerWeapons();
  drawMultiplayerShots();

  drawEffects();
  expansionDraw();
  drawDuelMatchDots();
  drawDuelRoundTransition();

}


/* ============================================================
   SHARED SURVIVAL COMBAT IN EVERY MULTIPLAYER MODE
   Both players use the ORIGINAL Survival arsenal, not a duplicate.
   The duel opponent is a temporary collision target, never a spawned teacher.
============================================================ */
let p1SnapshotDuringP2 = null;

// ALTER settings apply to both players and every new round. A simultaneous
// knockout awards 0.5 points each and a split red/blue round dot.
let duelPlayerMaxHP = 1500;
let duelRoundLimit = 3;
function duelPointsToWin() { return Math.floor(duelRoundLimit / 2) + 1; }
const DUEL_BETWEEN_ROUNDS_SECONDS = 3;
let duelRoundsWon = [0, 0];
let duelRoundWinners = [];
let duelRoundNumber = 1;
let duelBetweenRounds = 0;
let duelPreviousWinner = 0;
let duelMatchWinner = 0;
let duelRoundNeedsResolution = false;
function formatDuelPoints(points) {
  return Number.isInteger(points) ? String(points) : formatGameStat(points);
}
function resetDuelMatch() {
  duelRoundsWon = [0, 0];
  duelRoundWinners = [];
  duelRoundNumber = 1;
  duelBetweenRounds = 0;
  duelPreviousWinner = 0;
  duelMatchWinner = 0;
  duelRoundNeedsResolution = false;
}
function awardDuelRound(winner) {
  if (!duelActive() || !running || duelBetweenRounds > 0 || duelMatchWinner) return;
  if (winner !== 0 && winner !== 1 && winner !== 2) return;
  // 0 = both players were knocked out in the same frame.
  duelPreviousWinner = winner;
  duelRoundWinners.push(winner);
  if (winner !== 0) addDailyQuestProgress("duelRoundWin", 1, true);
  if (winner === 0) {
    duelRoundsWon[0] += 0.5;
    duelRoundsWon[1] += 0.5;
  } else {
    duelRoundsWon[winner - 1] += 1;
  }
  duelRoundNeedsResolution = false;
  mpHudLast = '';
  const p1Finished = duelRoundsWon[0] >= duelPointsToWin();
  const p2Finished = duelRoundsWon[1] >= duelPointsToWin();
  const finalRound = duelRoundWinners.length >= duelRoundLimit;
  if (p1Finished || p2Finished || finalRound) {
    // When the configured round cap is reached, compare total points.
    // Double knockouts contribute half a point to each side.
    duelMatchWinner = duelRoundsWon[0] === duelRoundsWon[1] ? 3 :
      duelRoundsWon[0] > duelRoundsWon[1] ? 1 : 2;
    loseGame();
    gameOverTitle.textContent = duelMatchWinner === 3 ? 'MATCH TIED!' :
      'PLAYER ' + duelMatchWinner + ' WINS THE MATCH!';
    gameOverSubtitle.textContent = 'DUEL FINAL  ·  P1 ' +
      formatDuelPoints(duelRoundsWon[0]) + ' - ' +
      formatDuelPoints(duelRoundsWon[1]) + ' P2';
  } else {
    // Start the existing full-screen 3-second announcement; no inputs
    // or projectiles carry over into the next round.
    duelBetweenRounds = DUEL_BETWEEN_ROUNDS_SECONDS;
    for (const p of [student,playerTwo]) {
      p.duelBurn=0; p.duelChill=0;
      p.fanKnockbackTimer=0; p.fanKnockbackVX=0;
    }
    survivalFireHeld = false;
    p2SurvivalState.survivalFireHeld = false;
    for (const key of Object.keys(mpKeys)) mpKeys[key] = false;
    keys.left = keys.right = keys.jump = false;
    dashRequested = false;
    student.vx = student.vy = 0;
    student.dashDuration = 0;
    playerTwo.vx = playerTwo.vy = 0;
    playerTwo.dashDuration = 0;
    survivalBullets.length = 0;
  clearArcadeEffects();
    railgunLaserFlashes.length = 0;
    hunterBullets.length = 0;
    clearDuelCollisionTargets();
  }
}
function resolveDuelRoundAfterCombat() {
  if (!duelActive() || !running || duelBetweenRounds > 0 || duelMatchWinner) return;
  // Evaluate both health pools together, after ALL attacks in the frame.
  // Previously the first lethal hit ended the round before the other
  // projectile could register, which also caused stuck double knockouts.
  if (!duelRoundNeedsResolution && student.health > 0 && playerTwo.health > 0) return;
  const p1Down = student.health <= 0;
  const p2Down = playerTwo.health <= 0;
  if (p1Down && p2Down) awardDuelRound(0);
  else if (p2Down) awardDuelRound(1);
  else if (p1Down) awardDuelRound(2);
  else duelRoundNeedsResolution = false;
}

function drawDuelMatchDots() {
  if (!duelActive()) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px monospace';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (5);
  ctx.fillStyle = '#e8efff';
  ctx.fillText('FIRST TO ' + duelPointsToWin() + ' · ROUND ' + duelRoundNumber + '/' + duelRoundLimit, W/2, 15);
  const count = duelRoundLimit;
  const dotGap = Math.min(23, (W - 160) / Math.max(1, count - 1));
  for (let i = 0; i < count; i++) {
    const x = W/2 + (i-(count-1)/2)*dotGap;
    const y = 34;
    ctx.beginPath();
    ctx.arc(x,y,6.5,0,Math.PI*2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#a6b1cb';
    if (i < duelRoundWinners.length && duelRoundWinners[i] === 0) {
      // Left half red, right half blue = simultaneous knockout.
      ctx.fillStyle = '#ff4d64';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#4599ff';
      ctx.fillRect(x, y-8, 8, 16);
      ctx.restore();
    } else {
      ctx.fillStyle = duelRoundWinners[i] === 1 ? '#ff4d64' :
        duelRoundWinners[i] === 2 ? '#4599ff' : 'rgba(17,24,46,.85)';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (i < duelRoundWinners.length ? 9 : 3);
      ctx.fill();
    }
    ctx.stroke();
  }
  ctx.font = 'bold 10px monospace';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (3);
  ctx.fillStyle = '#ff7588';
  ctx.textAlign = 'right';
  ctx.fillText('P1 RED  '+formatDuelPoints(duelRoundsWon[0]), W/2-46, 34);
  ctx.fillStyle = '#7db8ff';
  ctx.textAlign = 'left';
  ctx.fillText(formatDuelPoints(duelRoundsWon[1])+'  BLUE P2', W/2+46, 34);
  ctx.restore();
}
// Full-screen, new-wave-style round announcement. The game loop is paused
// while this is visible, so neither player can move, shoot, dash or reload.
function drawDuelRoundTransition() {
  if (!duelActive() || duelBetweenRounds <= 0) return;
  const nextRound = duelRoundNumber + 1;
  const secondsLeft = Math.max(1, Math.ceil(duelBetweenRounds));
  const pulse = 0.75 + 0.25 * Math.sin(gameplayNow() * .009);
  ctx.save();
  // Darken the entire arena so the announcement takes center stage.
  ctx.fillStyle = 'rgba(4, 7, 21, .86)';
  ctx.fillRect(0, 0, W, H);

  const bandTop = H * .16;
  const bandHeight = H * .69;
  const panel = ctx.createLinearGradient(0, bandTop, W, bandTop + bandHeight);
  panel.addColorStop(0, 'rgba(28, 12, 40, .96)');
  panel.addColorStop(.5, 'rgba(12, 24, 57, .98)');
  panel.addColorStop(1, 'rgba(8, 32, 55, .96)');
  ctx.fillStyle = panel;
  ctx.fillRect(0, bandTop, W, bandHeight);
  ctx.strokeStyle = '#70b9ff';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#4b94ff';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (24);
  ctx.beginPath();
  ctx.moveTo(0, bandTop);
  ctx.lineTo(W, bandTop);
  ctx.moveTo(0, bandTop + bandHeight);
  ctx.lineTo(W, bandTop + bandHeight);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (12);
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillStyle = duelPreviousWinner === 1 ? '#ff748c' :
    duelPreviousWinner === 2 ? '#75baff' : '#f2d5ff';
  ctx.shadowColor = ctx.fillStyle;
  ctx.fillText(duelPreviousWinner === 0 ? 'ROUND TIED · BOTH +0.5' :
    'PLAYER ' + duelPreviousWinner + ' WON ROUND ' + duelRoundNumber,
    W / 2, H * .225);

  ctx.font = 'bold ' + Math.min(86, Math.round(W * .093)) + 'px "Courier New", monospace';
  ctx.shadowColor = '#54c5ff';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (28 * pulse);
  ctx.fillStyle = '#e9faff';
  ctx.fillText('ROUND ' + nextRound, W / 2, H * .365);

  ctx.font = 'bold 19px "Courier New", monospace';
  ctx.fillStyle = '#9db5d8';
  ctx.shadowBlur = 0;
  ctx.fillText('STARTS IN', W / 2, H * .48);

  // The huge countdown is deliberately styled like Survival's wave timer.
  ctx.font = 'bold ' + Math.min(156, Math.round(H * .255)) + 'px "Courier New", monospace';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (24);
  ctx.strokeText(String(secondsLeft), W / 2, H * .65);
  ctx.fillStyle = '#ff4059';
  ctx.fillText(String(secondsLeft), W / 2, H * .65);

  // Carry the existing red/blue round results into the announcement.
  const count = duelRoundLimit;
  const gap = Math.min(34, (W - 160) / Math.max(1, count - 1));
  const dotY = H * .78;
  for (let i = 0; i < count; i++) {
    const x = W / 2 + (i - (count-1)/2) * gap;
    ctx.beginPath();
    ctx.arc(x, dotY, 10, 0, Math.PI * 2);
    if (i < duelRoundWinners.length && duelRoundWinners[i] === 0) {
      ctx.fillStyle = '#ff4d64';
      ctx.fill();
      ctx.save();ctx.clip();ctx.fillStyle = '#4599ff';
      ctx.fillRect(x, dotY-11, 11, 22);ctx.restore();
    } else {
      ctx.fillStyle = duelRoundWinners[i] === 1 ? '#ff4d64' :
        duelRoundWinners[i] === 2 ? '#4599ff' : '#182541';
      ctx.fill();
    }
    ctx.strokeStyle = i < duelRoundWinners.length ? '#ffffff' : '#7d91b5';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#000';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (4);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillStyle = '#ff8495';
  ctx.fillText('P1  ' + formatDuelPoints(duelRoundsWon[0]), W*.33, H*.81);
  ctx.fillStyle = '#7db8ff';
  ctx.fillText(formatDuelPoints(duelRoundsWon[1]) + '  P2', W*.67, H*.81);
  ctx.restore();
}
function duelHit(owner, amount) {
  const attacker=owner===2?playerTwo:(p1SnapshotDuringP2||student);
  if(attacker.deckWeakenTime>0)amount*=.5;
  if (!duelActive() || !running || duelBetweenRounds > 0 || duelMatchWinner) return false;
  // During Player 2's weapon callback, `student` temporarily represents P2.
  // P1's saved state is the actual opponent and must receive P2's damage.
  const victim = owner === 1 ? playerTwo : (p1SnapshotDuringP2 || student);
  if (victim.dashDuration > 0) return false;
  victim.health = Math.max(0, victim.health - Math.max(0, amount));
  mpHudLast = '';
  if (victim.health <= 0) duelRoundNeedsResolution = true;
  return true;
}
const duelTargets = [
  {duelPlayerId:1,x:0,y:0,w:30,h:50,hp:duelPlayerMaxHP,maxHp:duelPlayerMaxHP},
  {duelPlayerId:2,x:0,y:0,w:30,h:50,hp:duelPlayerMaxHP,maxHp:duelPlayerMaxHP}
];
function addDuelCollisionTargets() {
  if (!duelActive()) return;
  for (let i=0;i<2;i++) {
    const p = i===0 ? student : playerTwo;
    const target = duelTargets[i];
    target.x=p.x;target.y=p.y;target.w=p.w;target.h=p.h;
    target.hp=p.health;target.maxHp=duelPlayerMaxHP;
    if (!teachers.includes(target)) teachers.push(target);
  }
}
function clearDuelCollisionTargets() {
  for (let i=teachers.length-1;i>=0;i--) {
    if (teachers[i].duelPlayerId) teachers.splice(i,1);
  }
}

let protectorDomeSprite = null;
let protectorDomeSpriteRadius = 0;
function drawProtectorDome(p) {
  const r=PROTECTOR_RADIUS, x=p.x+p.w/2, y=p.y+p.h/2;
  const margin=20;
  if (x+r+margin<0 || x-r-margin>W || y+r+margin<0 || y-r-margin>H) return;
  if (!protectorDomeSprite || protectorDomeSpriteRadius!==r) {
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=2*(r+margin);
    const gctx=sprite.getContext('2d');
    gctx.save();gctx.translate(r+margin,r+margin);
  const g=gctx.createRadialGradient(0,0,r*.15,0,0,r);
  g.addColorStop(0,'rgba(0,155,255,.025)'); g.addColorStop(.8,'rgba(0,180,255,.09)'); g.addColorStop(1,'rgba(60,220,255,.28)');
  gctx.beginPath();gctx.arc(0,0,r,0,Math.PI*2);gctx.fillStyle=g;gctx.fill();gctx.save();gctx.clip();
  const a=24, h=Math.sqrt(3)*a;
  gctx.strokeStyle='rgba(80,220,255,.48)';gctx.lineWidth=1.2;
  gctx.beginPath();
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
    const cx=i*a*1.5,cy=j*h+(i%2)*h/2;
    for(let k=0;k<=6;k++){const t=k*Math.PI/3, xx=cx+a*Math.cos(t), yy=cy+a*Math.sin(t);if(k===0)gctx.moveTo(xx,yy);else gctx.lineTo(xx,yy);}
  }
  gctx.stroke();gctx.restore();gctx.beginPath();gctx.arc(0,0,r,0,Math.PI*2);gctx.strokeStyle='#66eaff';gctx.lineWidth=3;gctx.shadowColor='#00cfff';gctx.shadowBlur=12;gctx.stroke();gctx.restore();
    protectorDomeSprite=sprite;protectorDomeSpriteRadius=r;
  }
  ctx.drawImage(protectorDomeSprite,x-r-margin,y-r-margin);
}
