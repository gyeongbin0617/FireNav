#include <SoftwareSerial.h>

// HC-05 블루투스 통신 설정 (Arduino D10=RX, D11=TX)
SoftwareSerial bluetooth(10, 11);

// 가스 센서 핀 (A0, A1, A2)
const int SENSOR1 = A0;
const int SENSOR2 = A1;
const int SENSOR3 = A2;

// 가스 감지 기준값
const int gasThreshold = 400;

void setup() {
  // PC와 USB 시리얼 통신
  Serial.begin(9600);
  // HC-05 블루투스 통신
  bluetooth.begin(9600);

  Serial.println("Fire Detection System Started");
  bluetooth.println("Fire Detection System Started");

  // 가스 센서 예열 대기 (실제 발표 시 대기 시간이 길면 2000으로 줄여도 됩니다)
  delay(10000);
  Serial.println("Sensor Ready");
  bluetooth.println("Sensor Ready");
}

void loop() {
  // 1. 가스 센서값 읽기
  int s1 = analogRead(SENSOR1);
  int s2 = analogRead(SENSOR2);
  int s3 = analogRead(SENSOR3);

  // 2. 센서별 위험 여부 판단
  bool danger1 = (s1 > gasThreshold);
  bool danger2 = (s2 > gasThreshold);
  bool danger3 = (s3 > gasThreshold);

  // 3. PC 시리얼 모니터(웹 앱 연동)에 센서값 출력
  Serial.print("GAS1=");
  Serial.print(s1);
  Serial.print(", GAS2=");
  Serial.print(s2);
  Serial.print(", GAS3=");
  Serial.println(s3);

  // 4. 위험 감지 시 데이터 전송
  if (danger1) {
    bluetooth.println("FIR1 85");
    Serial.println("FIR1 WARNING");
  }
  if (danger2) {
    bluetooth.println("FIR2 85");
    Serial.println("FIR2 WARNING");
  }
  if (danger3) {
    bluetooth.println("FIR3 85");
    Serial.println("FIR3 WARNING");
  }

  // 5. 모든 센서가 안전한 경우
  if (!danger1 && !danger2 && !danger3) {
    Serial.println("STATUS=NORMAL");
  }

  delay(1000);
}