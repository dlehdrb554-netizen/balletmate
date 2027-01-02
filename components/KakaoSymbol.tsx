import React from "react";
import Svg, { Path } from "react-native-svg";

// 카카오 로그인 버튼 가이드의 말풍선 심볼. 모든 카카오 로그인 버튼에서 같이 쓴다.
export default function KakaoSymbol(){
 return <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 4C7 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 6l-.9 3.4c-.1.3.3.6.6.4l4-2.7c.4 0 .7.1 1.1.1 5 0 9-3.1 9-7S17 4 12 4z" fill="#000000" fillOpacity={0.85}/></Svg>;
}
