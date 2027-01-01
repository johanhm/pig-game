import type { PlayerOutfit } from "../../domain/model";
import { useEffect, useMemo, useRef } from "react";
import { createAvatarModel, getAvatarVisualStyle } from "./models/avatarModels";
import { disposeModel, requireJoint } from "./models/geometry";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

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
}) {
  const groupRef = useRef<THREE.Group>(null);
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
    </group>
  );
}
