from pydantic import BaseModel, Field, ConfigDict
from decimal import Decimal
from typing import Literal

class Login(BaseModel):
    username: str
    password: str

class Employee(Login):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=15, max_length=128)

class ProductInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    sku: str = Field(min_length=1,max_length=50)
    name: str = Field(min_length=1,max_length=200)
    category: str = Field(min_length=1,max_length=100)
    price: Decimal = Field(gt=0,max_digits=12,decimal_places=2)
    minimum: int = Field(default=5,ge=0,le=1000000)

class StockInput(BaseModel):
    change: int = Field(ge=-1000000,le=1000000)

class Item(BaseModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(gt=0,le=10000)

class OrderInput(BaseModel):
    customer: str = Field(min_length=1,max_length=150)
    items: list[Item] = Field(min_length=1,max_length=50)

class StatusInput(BaseModel):
    status: Literal['COMPLETED','CANCELLED']
