#include <SoftwareSerial.h>

// HC-05 블루투스 통신 설정 (Arduino D10=RX, D11=TX)
SoftwareSerial bluetooth(10, 11);

const int SENSOR1 = A0; // 위험 구역 1 (컴퓨터실)
const int SENSOR2 = A1; // 위험 구역 2 (보건실)
const int SENSOR3 = A2; // 위험 구역 3 (B2 교실)

const int buzzerPin = 8; // 능동 부저 핀

const int gasThreshold = 400;

// USB와 HC-05 양쪽으로 동일 메시지를 보내는 함수
void sendBoth(const String& msg) {
  Serial.println(msg);
  bluetooth.println(msg);
}

void setup() {
  Serial.begin(9600);
  bluetooth.begin(9600);

  pinMode(buzzerPin, OUTPUT);
  digitalWrite(buzzerPin, LOW);

  sendBoth("Fire Detection System Started");

  // 가스 센서 예열 대기 (10초)
  delay(10000);

  sendBoth("Sensor Ready");
}

void loop() {
  int s1 = analogRead(SENSOR1);
  int s2 = analogRead(SENSOR2);
  int s3 = analogRead(SENSOR3);

  bool danger1 = (s1 > gasThreshold);
  bool danger2 = (s2 > gasThreshold);
  bool danger3 = (s3 > gasThreshold);

  bool dangerDetected = danger1 || danger2 || danger3;

  String gasLine = "GAS1=" + String(s1) +
                   ", GAS2=" + String(s2) +
                   ", GAS3=" + String(s3);

  sendBoth(gasLine);

  if (danger1) sendBoth("FIR1 WARNING");
  if (danger2) sendBoth("FIR2 WARNING");
  if (danger3) sendBoth("FIR3 WARNING");

  if (!dangerDetected) {
    sendBoth("STATUS=NORMAL");
  }

  // 하나 이상의 센서가 감지되면 단속음(0.5초 온, 0.5초 오프), 총 1초 주기 유지
  if (dangerDetected) {
    digitalWrite(buzzerPin, HIGH);
    delay(500);
    digitalWrite(buzzerPin, LOW);
    delay(500);
  } else {
    digitalWrite(buzzerPin, LOW);
    delay(1000);
  }
}