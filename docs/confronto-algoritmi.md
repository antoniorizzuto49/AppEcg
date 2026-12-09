# Confronto della chiave con tre algoritmi (PTB-XL+)

PTB-XL+ (CC BY 4.0, uso commerciale consentito con attribuzione) contiene le misure di tre algoritmi: GE 12SL (usato per la chiave), Uni-G (Università di Glasgow) ed ECGdeli. Per ogni caso controllo che la categoria a cui porta ogni algoritmo sia accettata dalla chiave (FC, PR, QRS, asse).

Nota: i campi "Global" di ECGdeli sono il massimo tra le derivazioni (PRi_max, QRSd_max, RRi_max in feature_description.csv), non la misura globale clinica: per ECGdeli uso solo il PR come mediana del PQ per derivazione.

| Caso | Discrepanza ancora presente | Nota |
|---|---|---|
| ptbxl-02430 | Uni-G: QRS 154 ms (chiave stretto) | Flutter con risposta lenta: Uni-G misura un QRS di 154 ms, il 12SL 84 ms e il cardiologo non cita blocchi. Probabile onda F inclusa nel QRS da Uni-G. Chiave invariata: da far guardare al medico. |
| ptbxl-07079 | ECGdeli: PR 187 ms -> normale (chiave allungato_bav1) | BAV I: 12SL 234 ms, Uni-G 230 ms, ECGdeli 187 ms; il cardiologo scrive BAV I. Chiave invariata: da far guardare al medico. |
| ptbxl-11353 | Uni-G: PR 108 ms -> corto (chiave normale) | Uni-G misura PR 108 ms, 12SL 146 ms, ECGdeli in linea con 12SL. Chiave invariata: da far guardare al medico. |

Casi controllati: 87. Discrepanze corrette prima di questo elenco: 03155 (ECGdeli PR 202 ms: ora accetto anche PR allungato) e 19067 (Uni-G asse 0°: ora accetto anche asse normale).
