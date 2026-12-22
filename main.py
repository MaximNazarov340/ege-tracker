from __future__ import annotations

import csv
import hashlib
import json
import os
import sys
import uuid
from dataclasses import dataclass, asdict
from datetime import date
from pathlib import Path
from typing import Any

from PySide6.QtCore import QEasingCurve, QPointF, QPropertyAnimation, QRectF, Qt, QTimer, Signal, Property
from PySide6.QtGui import QColor, QFont, QLinearGradient, QPainter, QPainterPath, QPen
from PySide6.QtWidgets import (
    QApplication, QCheckBox, QComboBox, QDateEdit, QDialog, QDoubleSpinBox,
    QFileDialog, QFormLayout, QFrame, QGraphicsOpacityEffect, QGridLayout,
    QHBoxLayout, QLabel, QLineEdit, QMainWindow, QMessageBox, QPushButton,
    QScrollArea, QSizePolicy, QSpinBox, QStackedWidget, QVBoxLayout, QWidget,
)

BG = QColor('#0d1117')
CARD = QColor('#161b22')
BORDER = QColor('#30363d')
LIME = QColor('#a3e635')
PURPLE = QColor('#7c5cff')
CYAN = QColor('#00d4ff')
TEXT = QColor('#f0f6fc')
MUTED = QColor('#8b949e')
DIM = QColor('#21262d')
RED = QColor('#f85149')

DATA_DIR = Path.home() / '.ege-tracker'
DATA_DIR.mkdir(parents=True, exist_ok=True)
EXAM_FILE = DATA_DIR / 'mock-exams.json'
MANUAL_FILE = DATA_DIR / 'manual-solutions.json'


def load_json(path: Path, fallback: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        return fallback


def save_json(path: Path, value: Any) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


class AnimatedCard(QFrame):
    """Bento card with opacity entrance and small hover lift."""
    def __init__(self, parent: QWidget | None = None, accent: bool = False):
        super().__init__(parent)
        self.accent = accent
        self.setObjectName('accentCard' if accent else 'bentoCard')
        self.setAttribute(Qt.WidgetAttribute.WA_Hover, True)
        self._lift = 0
        self._opacity = QGraphicsOpacityEffect(self)
        self.setGraphicsEffect(self._opacity)
        self._fade = QPropertyAnimation(self._opacity, b'opacity', self)
        self._fade.setDuration(240)
        self._fade.setStartValue(0.0)
        self._fade.setEndValue(1.0)
        self._fade.setEasingCurve(QEasingCurve.Type.OutCubic)
        self._fade.start()
        self.setStyleSheet('QFrame#bentoCard{background:#161b22;border:1px solid #30363d;border-radius:16px;} QFrame#accentCard{background:#161b22;border:1px solid #a3e63555;border-radius:16px;}')

    def enterEvent(self, event):
        self.setStyleSheet('QFrame#bentoCard{background:#1b222c;border:1px solid #46515e;border-radius:16px;} QFrame#accentCard{background:#1d241b;border:1px solid #a3e635aa;border-radius:16px;}')
        super().enterEvent(event)

    def leaveEvent(self, event):
        self.setStyleSheet('QFrame#bentoCard{background:#161b22;border:1px solid #30363d;border-radius:16px;} QFrame#accentCard{background:#161b22;border:1px solid #a3e63555;border-radius:16px;}')
        super().leaveEvent(event)


class DonutWidget(QWidget):
    def __init__(self, value: float = 0, maximum: float = 27, center_text: str | None = None, parent=None):
        super().__init__(parent)
        self.value = value
        self.maximum = max(1, maximum)
        self.center_text = center_text
        self.setMinimumSize(150, 150)
        self._progress = 0.0
        self._anim = QPropertyAnimation(self, b'progress', self)
        self._anim.setDuration(500)
        self._anim.setStartValue(0.0)
        self._anim.setEndValue(float(value))
        self._anim.setEasingCurve(QEasingCurve.Type.OutCubic)
        self._anim.start()

    def getProgress(self): return self._progress
    def setProgress(self, value): self._progress = value; self.update()
    progress = Property(float, getProgress, setProgress)

    def paintEvent(self, event):
        p = QPainter(self); p.setRenderHint(QPainter.RenderHint.Antialiasing)
        side = min(self.width(), self.height()) - 22
        rect = QRectF((self.width()-side)/2, (self.height()-side)/2, side, side)
        pen = QPen(DIM, 12, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap)
        p.setPen(pen); p.drawArc(rect, 90*16, -360*16)
        if self._progress > 0:
            grad = QLinearGradient(rect.topLeft(), rect.bottomRight()); grad.setColorAt(0, LIME); grad.setColorAt(1, PURPLE)
            pen = QPen(grad, 12, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap)
            p.setPen(pen); p.drawArc(rect, 90*16, -int(360*16*min(1,self._progress/self.maximum)))
        p.setPen(TEXT); f = QFont('Consolas', 17, QFont.Weight.Bold); p.setFont(f)
        p.drawText(rect, Qt.AlignmentFlag.AlignCenter, self.center_text or f'{int(self._progress)}')


class WeekBars(QWidget):
    def __init__(self, values: list[int] | None = None, parent=None):
        super().__init__(parent); self.values = values or [1,3,2,4,0,0,0]; self.setMinimumHeight(155)

    def paintEvent(self, event):
        p = QPainter(self); p.setRenderHint(QPainter.RenderHint.Antialiasing)
        days = ['Mo','Tu','We','Th','Fr','Sa','Su']; w = self.width(); base = self.height()-28
        gap = max(10, (w-7*12)/8); x = gap
        for i, day in enumerate(days):
            h = max(18, min(92, 20 + self.values[i]*17)); r = QRectF(x, base-h, 12, h)
            if i == 3:
                grad = QLinearGradient(r.topLeft(), r.bottomLeft()); grad.setColorAt(0, LIME); grad.setColorAt(1, QColor(163,230,53,35)); p.setBrush(grad)
            else: p.setBrush(QColor('#21262d') if self.values[i] else QColor('#252a31'))
            p.setPen(Qt.PenStyle.NoPen); p.drawRoundedRect(r, 6, 6)
            p.setPen(LIME if i == 3 else MUTED); p.setFont(QFont('Segoe UI', 9)); p.drawText(QRectF(x-5,base+8,22,16),Qt.AlignmentFlag.AlignCenter,day)
            x += 12 + gap


class WaterCard(QWidget):
    addClicked = Signal()
    def __init__(self, amount='0.0L', parent=None): super().__init__(parent); self.amount=amount; self.setMinimumHeight(156)
    def paintEvent(self,event):
        p=QPainter(self);p.setRenderHint(QPainter.RenderHint.Antialiasing);r=QRectF(self.rect()).adjusted(1,1,-1,-1)
        grad=QLinearGradient(r.topLeft(),r.bottomRight());grad.setColorAt(0,PURPLE);grad.setColorAt(1,CYAN);p.setBrush(grad);p.setPen(Qt.PenStyle.NoPen);p.drawRoundedRect(r,16,16)
        wave=QPainterPath();wave.moveTo(r.left(),r.top()+r.height()*.48);wave.cubicTo(r.width()*.25,r.top()+r.height()*.35,r.width()*.55,r.top()+r.height()*.63,r.right(),r.top()+r.height()*.45);wave.lineTo(r.right(),r.bottom());wave.lineTo(r.left(),r.bottom());wave.closeSubpath();p.setBrush(QColor(255,255,255,28));p.drawPath(wave)
        p.setPen(TEXT);p.setFont(QFont('Segoe UI',11));p.drawText(18,28,'УНИКАЛЬНЫЕ ВАРИАНТЫ')
        p.setFont(QFont('Consolas',22,QFont.Weight.Bold));p.drawText(18,int(r.bottom()-18),self.amount)


class TimelineWidget(QWidget):
    def __init__(self, parent=None): super().__init__(parent); self.items=[('10:00','Практика по заданиям','Файлы из выбранной папки'),('11:30','Проверить слабые темы','Сфокусируйся на пустых заданиях')]; self.setMinimumHeight(138)
    def paintEvent(self,event):
        p=QPainter(self);p.setRenderHint(QPainter.RenderHint.Antialiasing);x=18;p.setPen(QPen(BORDER,1));p.drawLine(x,14,x,self.height()-14)
        for i,(time,title,sub) in enumerate(self.items):
            y=26+i*64;p.setBrush(LIME);p.setPen(Qt.PenStyle.NoPen);p.drawEllipse(QPointF(x,y),4,4);p.setPen(MUTED);p.setFont(QFont('Segoe UI',10));p.drawText(35,y+4,time)
            p.setPen(QPen(BORDER,1));p.setBrush(QColor('#161b22'));p.drawRoundedRect(QRectF(100,y-20,max(180,self.width()-116),48),11,11)
            p.setPen(TEXT);p.setFont(QFont('Segoe UI',10,QFont.Weight.DemiBold));p.drawText(114,y-1,title);p.setPen(MUTED);p.setFont(QFont('Segoe UI',8));p.drawText(114,y+16,sub)


class GoalList(QWidget):
    def __init__(self,parent=None):super().__init__(parent);self.goals=[['Папка решений просканирована',False],['Добавлен результат пробника',False],['Покрыть хотя бы 10 заданий',False]]
    def set_goals(self,values):self.goals=values;self.update()
    def paintEvent(self,event):
        p=QPainter(self);p.setRenderHint(QPainter.RenderHint.Antialiasing);y=22
        for label,done in self.goals:
            p.setBrush(QColor('#30363d'));p.setPen(Qt.PenStyle.NoPen);p.drawEllipse(QRectF(3,y-13,32,32))
            p.setPen(LIME if done else MUTED);p.setFont(QFont('Segoe UI',12,QFont.Weight.Bold));p.drawText(QRectF(3,y-13,32,32),Qt.AlignmentFlag.AlignCenter,'✓' if done else '•')
            p.setPen(MUTED if done else TEXT);p.setFont(QFont('Segoe UI',10));p.drawText(48,y+7,label)
            if done:p.setPen(QPen(MUTED,1));p.drawLine(48,y+3,min(self.width()-30,48+len(label)*6),y+3)
            p.setPen(QPen(DIM,1));p.drawLine(0,y+29,self.width(),y+29);y+=49


class AddSolutionsDialog(QDialog):
    def __init__(self,parent=None):
        super().__init__(parent);self.setWindowTitle('Добавить решения');self.setMinimumWidth(520);self.values={}
        root=QVBoxLayout(self);title=QLabel('Добавить решения по заданиям');title.setObjectName('dialogTitle');root.addWidget(title)
        note=QLabel('Отметь нужные номера и укажи количество вариантов.');note.setObjectName('muted');root.addWidget(note)
        grid=QGridLayout();grid.setSpacing(8);self.spins={}
        for i in range(1,28):
            box=QFrame();box.setObjectName('taskTile');lay=QVBoxLayout(box);lay.setContentsMargins(8,7,8,7)
            check=QCheckBox(f'{i:02}');spin=QSpinBox();spin.setRange(1,999);spin.setValue(1);spin.setEnabled(False);check.toggled.connect(spin.setEnabled);self.spins[i]=(check,spin);lay.addWidget(check);lay.addWidget(spin);grid.addWidget(box,(i-1)//7,(i-1)%7)
        root.addLayout(grid);buttons=QHBoxLayout();buttons.addStretch();cancel=QPushButton('Отмена');cancel.clicked.connect(self.reject);save=QPushButton('Добавить');save.setObjectName('primary');save.clicked.connect(self.accept);buttons.addWidget(cancel);buttons.addWidget(save);root.addLayout(buttons)
    def get_values(self):return {i:spin.value() for i,(check,spin) in self.spins.items() if check.isChecked()}


class ExamDialog(QDialog):
    def __init__(self,parent=None):
        super().__init__(parent);self.setWindowTitle('Добавить пробник');form=QFormLayout(self);self.day=QDateEdit();self.day.setCalendarPopup(True);self.day.setDate(date.today());self.score=QSpinBox();self.score.setRange(0,100);self.comment=QLineEdit();self.comment.setPlaceholderText('Необязательно');form.addRow('Дата',self.day);form.addRow('Балл 0–100',self.score);form.addRow('Комментарий',self.comment);btn=QPushButton('Сохранить');btn.setObjectName('primary');btn.clicked.connect(self.accept);form.addRow(btn)


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__();self.setWindowTitle('ЕГЭ · Трекер');self.resize(1360,900);self.setMinimumSize(980,680)
        self.manual=load_json(MANUAL_FILE,[0]*27);self.exams=load_json(EXAM_FILE,[]);self.counts=[0]*27;self.folder='';self.unique=0
        self.pages=QStackedWidget();self.setCentralWidget(self.pages)
        self.dashboard=self.make_dashboard();self.pages.addWidget(self.dashboard);self.pages.addWidget(self.make_solutions());self.pages.addWidget(self.make_exams());self.pages.addWidget(self.make_reports())
        self.build_shell();self.refresh()

    def build_shell(self):
        central=QWidget();layout=QVBoxLayout(central);layout.setContentsMargins(22,16,22,18);layout.setSpacing(14)
        top=QHBoxLayout();brand=QLabel('✦  ЕГЭ · Трекер');brand.setObjectName('brand');top.addWidget(brand);top.addStretch()
        self.nav_buttons=[]
        for i,label in enumerate(['Обзор','Решения','Пробники','Отчёты']):
            b=QPushButton(label);b.setObjectName('nav');b.clicked.connect(lambda _,idx=i:self.go(idx));top.addWidget(b);self.nav_buttons.append(b)
        top.addSpacing(14);folder=QPushButton('⌂  Выбрать папку');folder.setObjectName('quiet');folder.clicked.connect(self.choose_folder);top.addWidget(folder)
        layout.addLayout(top);line=QFrame();line.setFrameShape(QFrame.Shape.HLine);line.setStyleSheet('color:#30363d');layout.addWidget(line);layout.addWidget(self.pages,1);self.setCentralWidget(central)

    def card(self,title:str,widget:QWidget|None=None,accent=False)->AnimatedCard:
        c=AnimatedCard(accent=accent);l=QVBoxLayout(c);l.setContentsMargins(20,18,20,18);l.setSpacing(10)
        if title:
            t=QLabel(title.upper());t.setObjectName('section');l.addWidget(t)
        if widget:l.addWidget(widget,1)
        return c

    def make_dashboard(self):
        page=QWidget();outer=QVBoxLayout(page);outer.setContentsMargins(0,0,0,0);outer.setSpacing(14)
        hello=QLabel('Привет, готовимся к ЕГЭ');hello.setObjectName('hello');outer.addWidget(hello)
        grid=QGridLayout();grid.setSpacing(16)
        self.workout=WeekBars([1,2,1,3,0,0,0]);grid.addWidget(self.card('Решения за неделю',self.workout),0,0)
        self.donut=DonutWidget(0,27,'0 / 27');grid.addWidget(self.card('Покрытие заданий',self.donut),0,1)
        self.water=WaterCard('0');grid.addWidget(self.card('',self.water,True),0,2)
        goals=GoalList();self.goals=goals;grid.addWidget(self.card('Цели подготовки',goals),0,3,2,1)
        self.timeline=TimelineWidget();grid.addWidget(self.card('План подготовки',self.timeline),1,0,1,3)
        outer.addLayout(grid);outer.addStretch(1);return page

    def make_solutions(self):
        page=QWidget();outer=QVBoxLayout(page);outer.setContentsMargins(0,0,0,0);head=QHBoxLayout();title=QLabel('Решения');title.setObjectName('pageTitle');head.addWidget(title);head.addStretch();add=QPushButton('+  Добавить решения');add.setObjectName('primary');add.clicked.connect(self.add_manual);scan=QPushButton('Сканировать папку');scan.setObjectName('quiet');scan.clicked.connect(self.choose_folder);head.addWidget(add);head.addWidget(scan);outer.addLayout(head)
        self.solution_grid=QGridLayout();self.solution_grid.setSpacing(12);outer.addLayout(self.solution_grid);outer.addStretch();return page

    def make_exams(self):
        page=QWidget();outer=QVBoxLayout(page);head=QHBoxLayout();title=QLabel('Пробники');title.setObjectName('pageTitle');head.addWidget(title);head.addStretch();add=QPushButton('+  Добавить пробник');add.setObjectName('primary');add.clicked.connect(self.add_exam);head.addWidget(add);outer.addLayout(head)
        self.exam_summary=QLabel('Баллы по датам');self.exam_summary.setObjectName('section');outer.addWidget(self.exam_summary)
        self.exam_list=QVBoxLayout();outer.addLayout(self.exam_list);outer.addStretch();return page

    def make_reports(self):
        page=QWidget();outer=QVBoxLayout(page);title=QLabel('Отчёты');title.setObjectName('pageTitle');outer.addWidget(title);self.report_text=QLabel();self.report_text.setObjectName('reportText');self.report_text.setWordWrap(True);outer.addWidget(self.report_text);btn=QPushButton('Экспорт CSV');btn.setObjectName('primary');btn.clicked.connect(self.export_csv);outer.addWidget(btn,0,Qt.AlignmentFlag.AlignLeft);outer.addStretch();return page

    def go(self,index):self.pages.setCurrentIndex(index);self.refresh()

    def choose_folder(self):
        selected=QFileDialog.getExistingDirectory(self,'Выбери папку с решениями',str(Path.home()))
        if not selected:return
        self.folder=selected;self.scan(selected);self.refresh()

    def scan(self,root):
        counts=[0]*27;seen=set();found=0
        for base,dirs,files in os.walk(root):
            dirs[:]=[d for d in dirs if d not in {'.git','node_modules','.venv','venv','__pycache__'}]
            for name in files:
                import re
                match=re.fullmatch(r'(\d+)\.py',name,re.I)
                if not match:continue
                task=int(match.group(1))
                if not 1<=task<=27:continue
                try:
                    digest=hashlib.sha256(Path(base,name).read_bytes()).hexdigest();identity=(task,digest)
                except OSError:continue
                found+=1
                if identity in seen:continue
                seen.add(identity);counts[task-1]+=1
        self.counts=counts;self.unique=len(seen);self.statusBar().showMessage(f'Найдено {found} файлов · {self.unique} уникальных вариантов',5000)

    def add_manual(self):
        dialog=AddSolutionsDialog(self)
        if dialog.exec()!=QDialog.DialogCode.Accepted:return
        values=dialog.get_values()
        if not values:return
        for task,count in values.items():self.manual[task-1]+=count
        save_json(MANUAL_FILE,self.manual);self.refresh()

    def add_exam(self):
        dialog=ExamDialog(self)
        if dialog.exec()!=QDialog.DialogCode.Accepted:return
        self.exams.append({'id':str(uuid.uuid4()),'date':dialog.day.date().toString('yyyy-MM-dd'),'score':dialog.score.value(),'comment':dialog.comment.text().strip()})
        self.exams.sort(key=lambda x:x['date']);save_json(EXAM_FILE,self.exams);self.refresh()

    def refresh(self):
        total=[a+b for a,b in zip(self.counts,self.manual)];covered=sum(1 for n in total if n)
        self.donut.value=covered;self.donut.maximum=27;self.donut.center_text=f'{covered} / 27';self.donut._anim.stop();self.donut._anim.setStartValue(0);self.donut._anim.setEndValue(covered);self.donut._anim.start()
        self.water.amount=str(sum(total));self.water.update()
        if hasattr(self,'solution_grid'):
            while self.solution_grid.count():
                item=self.solution_grid.takeAt(0)
                if item.widget():item.widget().deleteLater()
            for i,n in enumerate(total):
                w=QLabel(f'<span style="color:#a3e635;font-size:12px">ЗАДАНИЕ {i+1:02}</span><br><span style="font: bold 36px Consolas;color:#f0f6fc">{n}</span><br><span style="color:#8b949e">решений</span>');w.setObjectName('solutionTile');self.solution_grid.addWidget(w,i//6,i%6)
        if hasattr(self,'exam_list'):
            while self.exam_list.count():
                item=self.exam_list.takeAt(0)
                if item.widget():item.widget().deleteLater()
            for exam in self.exams:
                row=QLabel(f"{exam['date']}     <b style='font-size:22px;color:#a3e635'>{exam['score']}</b> / 100     {exam.get('comment','')}");row.setObjectName('examRow');self.exam_list.addWidget(row)
        if hasattr(self,'report_text'):
            self.report_text.setText(f'<h2>{sum(total)} уникальных решений</h2><p>{covered} из 27 типов заданий покрыто</p><p>{len(self.exams)} пробников сохранено</p>')

    def export_csv(self):
        path,_=QFileDialog.getSaveFileName(self,'Сохранить CSV',str(Path.home()/'ege-report.csv'),'CSV (*.csv)')
        if not path:return
        total=[a+b for a,b in zip(self.counts,self.manual)]
        with open(path,'w',newline='',encoding='utf-8-sig') as file:
            writer=csv.writer(file,delimiter=';');writer.writerow(['Номер задания','Количество решений']);writer.writerows((i+1,n) for i,n in enumerate(total))


def apply_theme(app):
    app.setStyle('Fusion')
    app.setStyleSheet('''
    QWidget{background:#0d1117;color:#f0f6fc;font-family:"Segoe UI",sans-serif;font-size:13px}
    QLabel#brand{font-size:16px;font-weight:700;color:#f0f6fc;padding:4px}
    QLabel#section{font-size:11px;color:#8b949e;font-weight:700;letter-spacing:1px}
    QLabel#hello{font-size:31px;font-weight:600;color:#f0f6fc;padding:4px 0 2px}
    QLabel#pageTitle{font-size:28px;font-weight:700;color:#f0f6fc;padding:6px}
    QLabel#muted{color:#8b949e;font-size:12px}
    QPushButton{border:1px solid #30363d;border-radius:9px;padding:8px 13px;background:#161b22;color:#f0f6fc}
    QPushButton:hover{background:#222a33;border-color:#53606d}
    QPushButton#primary{background:#a3e635;color:#17200b;border:0;font-weight:700;padding:10px 16px}
    QPushButton#primary:hover{background:#bbf451}
    QPushButton#quiet{background:#161b22;border:1px solid #30363d}
    QLineEdit,QSpinBox,QDoubleSpinBox,QDateEdit,QComboBox{background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;color:#f0f6fc;selection-background-color:#a3e635}
    QSpinBox::up-button,QSpinBox::down-button{width:16px;border:0}
    QCheckBox{color:#f0f6fc;font-weight:600}
    QCheckBox::indicator{width:16px;height:16px;border:1px solid #48515d;border-radius:5px;background:#0d1117}
    QCheckBox::indicator:checked{background:#a3e635;border-color:#a3e635}
    QFrame#taskTile{background:#161b22;border:1px solid #30363d;border-radius:10px}
    QLabel#solutionTile{background:#161b22;border:1px solid #30363d;border-radius:14px;padding:16px;min-height:110px}
    QLabel#examRow{background:#161b22;border:1px solid #30363d;border-radius:12px;padding:16px}
    QLabel#reportText{background:#161b22;border:1px solid #30363d;border-radius:16px;padding:24px}
    QStatusBar{color:#8b949e;background:#0d1117}
    QScrollBar:vertical{background:#0d1117;width:9px}QScrollBar::handle:vertical{background:#30363d;border-radius:4px}
    ''')


def main():
    app=QApplication(sys.argv);app.setApplicationName('ЕГЭ · Трекер');apply_theme(app)
    window=MainWindow();window.show();sys.exit(app.exec())

if __name__=='__main__':main()
