"""
YHQ (Yo'l harakati qoidalari) viktorinasi savollari.
YPX posti to'xtatganda yoki radar qayd etganda o'yinchiga bitta savol beriladi.
"""
from __future__ import annotations

from sqlalchemy import JSON, Boolean, CheckConstraint, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.db.base import Base, TimestampMixin
from app.models.enums import QuestionCategory, str_enum


class Question(TimestampMixin, Base):
    __tablename__ = "questions"
    __table_args__ = (
        CheckConstraint("difficulty >= 1 AND difficulty <= 3", name="difficulty_range"),
        CheckConstraint("fine_discount_pct >= 0 AND fine_discount_pct <= 100", name="discount_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[str]] = mapped_column(JSON, nullable=False)  # 2..5 ta javob varianti
    correct_index: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)  # to'g'ri javob izohi
    rule_reference: Mapped[str] = mapped_column(String(64), default="", nullable=False)  # "YHQ 10-bob"
    category: Mapped[QuestionCategory] = mapped_column(
        str_enum(QuestionCategory), default=QuestionCategory.UMUMIY, nullable=False
    )
    difficulty: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)  # yo'l belgisi rasmi

    # --- Mukofot ---
    knowledge_points: Mapped[int] = mapped_column(Integer, default=10, nullable=False)  # "Bilim bali"
    fine_discount_pct: Mapped[int] = mapped_column(Integer, default=50, nullable=False)  # jarimadan chegirma

    # --- Statistika ---
    times_shown: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    times_correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    @validates("options")
    def _validate_options(self, _key, value):
        if not isinstance(value, list) or not 2 <= len(value) <= 5:
            raise ValueError("Savolda 2 tadan 5 tagacha javob varianti bo'lishi kerak")
        if any(not isinstance(item, str) or not item.strip() for item in value):
            raise ValueError("Javob variantlari bo'sh bo'lmasligi kerak")
        return value

    @validates("correct_index")
    def _validate_correct(self, _key, value):
        if value < 0:
            raise ValueError("correct_index manfiy bo'lishi mumkin emas")
        if self.options is not None and value >= len(self.options):
            raise ValueError("correct_index variantlar sonidan katta")
        return value

    def check(self, answer_index: int) -> bool:
        return answer_index == self.correct_index

    @property
    def success_rate(self) -> float:
        return round(self.times_correct / self.times_shown * 100, 1) if self.times_shown else 0.0

    def public_dict(self) -> dict:
        """O'yinchiga yuboriladigan ko'rinish — to'g'ri javobsiz."""
        return {
            "id": self.id,
            "text": self.text,
            "options": self.options,
            "category": self.category.value,
            "difficulty": self.difficulty,
            "image_url": self.image_url,
        }
