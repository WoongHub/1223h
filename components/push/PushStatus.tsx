"use client";

import { useEffect, useState } from "react";
import { enablePush, isPushOn, PushProblem } from "./push";

type State = "checking" | "off" | "asking" | "on";

/** 이 기기의 알림 상태. turnOn 은 버튼을 누른 직후에 불러야 한다. */
export function usePush() {
  const [state, setState] = useState<State>("checking");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let alive = true;
    isPushOn().then(
      (on) => alive && setState(on ? "on" : "off"),
      () => alive && setState("off"),
    );
    return () => {
      alive = false;
    };
  }, []);

  function turnOn() {
    setProblem("");
    setState("asking");
    enablePush().then(
      () => setState("on"),
      (error: unknown) => {
        setState("off");
        setProblem(error instanceof PushProblem ? error.message : "알림을 켜지 못했어요. 다시 시도해 주세요.");
      },
    );
  }

  return { state, problem, turnOn };
}

/** 헛걸음 방지를 켠 장소에 보여주는 안내 */
export function PushStatus({ state, problem, turnOn }: ReturnType<typeof usePush>) {
  if (state === "checking") return null;
  if (state === "on") return <small>사이트를 닫아도 새 제보가 올라오면 이 기기로 알려드려요.</small>;
  if (state === "asking") return <small>알림을 켜는 중이에요.</small>;
  return (
    <>
      <small role={problem ? "alert" : undefined}>
        {problem || "지금은 사이트를 열어 둘 때만 알려드려요."}
      </small>
      <button onClick={turnOn}>이 기기로 알림 받기</button>
    </>
  );
}
