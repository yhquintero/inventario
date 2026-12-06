# Mantener los atributos requeridos por bibliotecas; no conservar todas las clases.
-keepattributes Signature,InnerClasses,EnclosingMethod
# Conservar mapping.txt fuera del APK para diagnosticar crashes de la versión exacta.
# Tink (cifrado de la clave de licencia) trae anotaciones de Error Prone que solo
# existen en tiempo de compilación. R8 las pide al no encontrarlas en el APK:
# se declaran ausentes en lugar de empaquetar una dependencia que no se usa.
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
