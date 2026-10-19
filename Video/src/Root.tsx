import { MyComposition } from "./Composition";
import { IntroComposition } from "./intro/Intro";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <IntroComposition />
      <MyComposition />
    </>
  );
};
