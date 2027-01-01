import type { PlayerOutfit } from "../../domain/model";
import { useEffect, useMemo, useRef } from "react";
import { createAvatarModel, getAvatarVisualStyle } from "./models/avatarModels";
import { disposeModel, requireJoint } from "./models/geometry";
import * as THREE from "three";
import { createPortal, useFrame } from "@react-three/fiber";
import { orchardAppleFruit, orchardLowAppleFruit } from "../../domain/activities/orchard";
import type { OrchardPickFrame } from "../shared/orchardAnimation";

export function ActorFigure({
  primaryColor,
  characterId,
  secondaryColor,
  isWalking,
  avatarStyle,
  jumpAmountRef,
  hairStyle = "default",
  eyeStyle = "default",
  foreheadStar = false,
  scale = 1,
  pose = "default",
  outfit,
  orchardPickRef,
  orchardThanksRef,
}: {
  primaryColor: string;
  characterId?: string;
  secondaryColor: string;
  isWalking: boolean;
  avatarStyle: "human" | "hen" | "unicorn" | "trex";
  jumpAmountRef?: { current: number };
  hairStyle?: "default" | "sweptLong" | "hamnaLong";
  eyeStyle?: "default" | "rainbow";
  foreheadStar?: boolean;
  scale?: number;
  pose?: "default" | "hug";
  outfit?: PlayerOutfit;
  orchardPickRef?: { current: OrchardPickFrame | null };
  orchardThanksRef?: { current: number };
}) {
  const groupRef = useRef<THREE.Group>(null);
  const lowAppleRef = useRef<THREE.Group>(null);
  const highAppleRef = useRef<THREE.Group>(null);
  const model = useMemo(
    () =>
      createAvatarModel(avatarStyle, primaryColor, secondaryColor, {
        ...getAvatarVisualStyle(characterId),
        ...(outfit ? { outfit } : {}),
        ...(hairStyle === "hamnaLong"
          ? { hair: "long" }
          : hairStyle === "sweptLong"
            ? { hair: "swept" }
            : {}),
        ...(eyeStyle === "rainbow" ? { rainbow: true } : {}),
        ...(foreheadStar ? { star: true } : {}),
      }),
    [
      avatarStyle,
      primaryColor,
      secondaryColor,
      characterId,
      hairStyle,
      eyeStyle,
      foreheadStar,
      outfit,
    ],
  );
  useEffect(() => () => disposeModel(model), [model]);
  const headRef = { current: requireJoint(model, "head") };
  const leftArmRef = { current: requireJoint(model, "leftArm") };
  const rightArmRef = { current: requireJoint(model, "rightArm") };
  const leftLegRef = { current: requireJoint(model, "leftLeg") };
  const rightLegRef = { current: requireJoint(model, "rightLeg") };
  const tailRef = { current: avatarStyle === "human" ? null : requireJoint(model, "tail") };
  const jawRef = { current: avatarStyle === "trex" ? requireJoint(model, "jaw") : null };
  const isHugPose = pose === "hug";
  const isHen = avatarStyle === "hen";
  const isUnicorn = avatarStyle === "unicorn";
  const isTrex = avatarStyle === "trex";

  useFrame(({ clock }) => {
    if (!groupRef.current) {
      return;
    }

    const t = clock.getElapsedTime();
    const pick = orchardPickRef?.current;
    if (lowAppleRef.current) lowAppleRef.current.visible = !!pick?.held && pick.mode === "low";
    if (highAppleRef.current) highAppleRef.current.visible = !!pick?.held && pick.mode !== "low";
    if (pick && avatarStyle === "human") {
      groupRef.current.position.y = 0;
      groupRef.current.rotation.set(0, 0, 0);
      headRef.current.rotation.set(-0.12 * pick.reach, 0, 0.08 * pick.thanks);
      const grip = pick.mode === "low" ? 0 : pick.approachMix;
      leftArmRef.current.rotation.set(-1.25 * grip + pick.swing * 0.39, 0, 0.08 * grip);
      rightArmRef.current.rotation.set(-1.25 * grip - pick.swing * 0.39, 0, -0.08 * grip);
      // The selected fruit is anchored in the actual orchard local frame.
      // Face the trunk and aim the rigid arm towards that fruit, not a generic
      // waving gesture. Left reaches high; right reaches the lower branch.
      const arm = pick.mode === "low" ? rightArmRef.current : leftArmRef.current;
      const fruit = pick.mode === "low" ? orchardLowAppleFruit : orchardAppleFruit;
      if (pick.reach > 0) {
        const direction = new THREE.Vector3(
          -fruit.x / (scale * model.scale.x) - arm.position.x,
          (fruit.y - pick.footY) / scale - arm.position.y,
          (pick.localZ - fruit.z) / scale - arm.position.z,
        );
        if (direction.lengthSq() > 1e-6)
          arm.quaternion.slerp(
            new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, -1, 0),
              direction.normalize(),
            ),
            pick.reach,
          );
      }
      leftLegRef.current.rotation.set(pick.swing * 0.37, 0, 0);
      rightLegRef.current.rotation.set(-pick.swing * 0.37, 0, 0);
      return;
    }
    const thanks = orchardThanksRef?.current ?? 0;
    if (thanks > 0 && avatarStyle === "human") {
      groupRef.current.position.y = 0;
      groupRef.current.rotation.set(0.07 * thanks, 0, 0);
      headRef.current.rotation.set(0.13 * thanks, 0, 0);
      leftArmRef.current.rotation.set(-0.25 * thanks, 0, 0);
      rightArmRef.current.rotation.set(-0.25 * thanks, 0, 0);
      leftLegRef.current.rotation.set(0, 0, 0);
      rightLegRef.current.rotation.set(0, 0, 0);
      return;
    }
    const walkSwing = isWalking ? Math.sin(t * 8.4) : Math.sin(t * 2.2) * 0.12;
    const jumpAmount = jumpAmountRef?.current ?? 0;
    const jumpPose = Math.min(1, jumpAmount / 0.86);
    const cuddleBounce = isHugPose ? Math.sin(t * 6.2) * 0.03 : 0;
    groupRef.current.position.y = isWalking
      ? Math.abs(Math.sin(t * 8.4)) * 0.07
      : Math.sin(t * 2.2) * 0.02 + cuddleBounce;
    groupRef.current.rotation.y = isWalking ? Math.sin(t * 6) * 0.04 : isHugPose ? 0.03 : 0;
    groupRef.current.rotation.x = isHen ? -jumpPose * 0.08 : 0;
    groupRef.current.rotation.z = isHen
      ? Math.sin(t * (jumpPose > 0 ? 16 : 3.4)) * 0.05 * jumpPose
      : 0;

    if (isUnicorn) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 : Math.sin(t * 2.8) * 0.04 + jumpPose * 0.08;
        headRef.current.rotation.z = isWalking
          ? Math.sin(t * 4.4) * 0.05
          : Math.sin(t * 2.2) * 0.03;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose ? -0.18 : walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose ? -0.14 : -walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.16 : -walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.12 : walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (tailRef.current) {
        tailRef.current.rotation.x = -0.38 + Math.sin(t * 3.6) * 0.07;
        tailRef.current.rotation.y = Math.sin(t * 2.8) * 0.08;
      }

      return;
    }

    if (isTrex) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.16 : Math.sin(t * 3.1) * 0.05 + jumpPose * 0.06;
        headRef.current.rotation.z = isWalking
          ? Math.sin(t * 4.8) * 0.03
          : Math.sin(t * 2.1) * 0.02;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose
          ? -0.56
          : 0.42 + walkSwing * 0.18 - jumpPose * 0.18;
        leftArmRef.current.rotation.z = isHugPose ? 0.32 : 0.12;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose
          ? -0.56
          : 0.42 - walkSwing * 0.18 - jumpPose * 0.18;
        rightArmRef.current.rotation.z = isHugPose ? -0.32 : -0.12;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.08 : -walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.08 : walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (tailRef.current) {
        tailRef.current.rotation.y = -0.16 + Math.sin(t * 3.5) * 0.12;
        tailRef.current.rotation.z = Math.sin(t * 2.7) * 0.06;
      }

      if (jawRef.current) {
        jawRef.current.rotation.x = isHugPose ? 0.12 : 0.05 + Math.max(0, Math.sin(t * 2.6)) * 0.08;
      }

      return;
    }

    if (isHen) {
      leftLegRef.current.rotation.z = walkSwing * 0.3;
      rightLegRef.current.rotation.z = -walkSwing * 0.3;
      leftArmRef.current.rotation.x = jumpPose * 0.75 * Math.sin(t * 15);
      rightArmRef.current.rotation.x = -jumpPose * 0.75 * Math.sin(t * 15);
      headRef.current.rotation.z = -walkSwing * 0.045;
      if (tailRef.current) tailRef.current.rotation.y = Math.sin(t * 3.4) * 0.06;
      return;
    }
    if (!isHen) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 + Math.sin(t * 5.6) * 0.03 : jumpPose * 0.12;
        headRef.current.rotation.z = isHugPose
          ? -0.12 + Math.sin(t * 5.2) * 0.02
          : -0.04 + (isWalking ? Math.sin(t * 4.6) * 0.03 : Math.sin(t * 2.4) * 0.04);
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4) * 0.06
          : walkSwing * 0.42 - jumpPose * 1.05;
        leftArmRef.current.rotation.y = isHugPose ? -0.18 : 0;
        leftArmRef.current.rotation.z = isHugPose ? 0.96 : 0;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4 + 0.45) * 0.06
          : -walkSwing * 0.42 - jumpPose * 1.05;
        rightArmRef.current.rotation.y = isHugPose ? 0.18 : 0;
        rightArmRef.current.rotation.z = isHugPose ? -0.96 : 0;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2) * 0.02
          : -walkSwing * 0.3 + jumpPose * 0.64;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2 + 0.35) * 0.02
          : walkSwing * 0.3 + jumpPose * 0.64;
      }
    }
  });

  return (
    <group ref={groupRef} scale={scale}>
      <primitive object={model} dispose={null} />
      {orchardPickRef && avatarStyle === "human" ? (
        <>
          {createPortal(
            <group ref={lowAppleRef} position={[0, -0.19, 0.075]} visible={false}>
              <AppleInHand />
            </group>,
            requireJoint(model, "rightHand"),
          )}
          {createPortal(
            <group ref={highAppleRef} position={[0, -0.19, 0.075]} visible={false}>
              <AppleInHand />
            </group>,
            requireJoint(model, "leftHand"),
          )}
        </>
      ) : null}
    </group>
  );
}

function AppleInHand() {
  return (
    <>
      <mesh castShadow>
        <sphereGeometry args={[0.105, 12, 8]} />
        <meshStandardMaterial color="#b52226" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.11, 0]}>
        <boxGeometry args={[0.02, 0.06, 0.02]} />
        <meshStandardMaterial color="#634329" />
      </mesh>
    </>
  );
}
