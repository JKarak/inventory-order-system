import os
from datetime import datetime, timedelta, timezone
import jwt
from pwdlib import PasswordHash
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from database import get_db
from models import User

hasher = PasswordHash.recommended()
secret = os.environ['JWT_SECRET']
bearer = HTTPBearer(auto_error=False)

def token(user):
    return jwt.encode({'sub':str(user.id),'exp':datetime.now(timezone.utc)+timedelta(hours=1)},secret,algorithm='HS256')

def current_user(credentials=Depends(bearer), db=Depends(get_db)):
    try:
        user = db.get(User,int(jwt.decode(credentials.credentials,secret,algorithms=['HS256'],options={'require':['exp','sub']})['sub']))
        if user and user.active:
            return user
    except (jwt.InvalidTokenError, ValueError, AttributeError, KeyError):
        pass
    raise HTTPException(401,'Войдите в систему')

def admin(user=Depends(current_user)):
    if user.role != 'ADMIN':
        raise HTTPException(403,'Требуются права администратора')
    return user
